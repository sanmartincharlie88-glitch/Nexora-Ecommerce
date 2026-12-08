# Deploying Nexora

Two ways to run Nexora:

1. **Docker Compose on one machine** for local use, demos and CI. Fully implemented and tested.
2. **AWS** (EC2, RDS, S3, CloudFront, Secrets Manager, CloudWatch, IAM, VPC). Designed and documented
   here, with ready-to-use files in [`infrastructure/aws`](../infrastructure/aws).

> **Nothing in this repository creates AWS resources, and nothing has been deployed.** Every AWS step
> below is for you to run, in your own account, at your own cost. The GitHub deploy workflow only runs
> when a person starts it, types `deploy` to confirm, and a reviewer approves it. It also does nothing
> until you set its repository variables.

## 1. Docker Compose

```bash
./scripts/init-env.sh        # .env with random secrets (git-ignored, mode 600)
docker compose up --build -d --wait
```

| Service | Image | Network | Published |
| --- | --- | --- | --- |
| `proxy` | `infrastructure/nginx` | app | `127.0.0.1:8080` |
| `frontend` | `frontend/Dockerfile` | app | no |
| `backend` | `backend/Dockerfile` | app, data | no |
| `mysql` | `mysql:8.4` (digest-pinned) | data (internal, no internet) | no |
| `mailpit` | `axllent/mailpit` | app | `127.0.0.1:8025` |

All containers have health checks. Start order is MySQL, then the API, then the proxy. Data lives in
the `mysql-data` and `uploads` volumes.

```bash
docker compose ps                     # health
docker compose logs -f backend        # API logs
docker compose down                   # stop (keeps data)
docker compose down --volumes         # stop and delete data
```

**Multi-architecture images.** Every Dockerfile builds for `linux/amd64` and `linux/arm64`. The build
stages run on the builder's own platform, so cross-builds don't need emulation for Maven or Vite:

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t nexora-backend ./backend
```

## 2. AWS architecture

```mermaid
flowchart TB
    user([Customers and admins]) -->|HTTPS| r53[Route 53]
    r53 --> alb
    stripe([Stripe]) -->|webhooks, HTTPS| alb

    subgraph vpc[VPC 10.0.0.0/16, two Availability Zones]
        subgraph pub[Public subnets]
            alb[Application Load Balancer<br/>ACM certificate, HTTP to HTTPS redirect]
            nat[NAT gateway]
        end
        subgraph app[Private app subnet]
            ec2[EC2 t4g, Amazon Linux 2023 ARM64<br/>Docker Compose: proxy, frontend, backend]
        end
        subgraph data[Private database subnets]
            rds[(RDS MySQL 8.4<br/>encrypted, TLS required)]
        end
    end

    alb -->|8080, from the ALB's security group only| ec2
    ec2 -->|3306, from the app's security group only| rds
    ec2 -->|outbound via NAT| nat
    nat --> stripe
    ec2 --> s3[(S3 product images<br/>private, Block Public Access)]
    cf[CloudFront, Origin Access Control] --> s3
    user -->|images| cf
    ec2 --> sm[Secrets Manager]
    ec2 --> cw[CloudWatch Logs and metrics]
    ec2 --> ecr[ECR images]
    gh[GitHub Actions<br/>OIDC, no stored keys] -->|push images| ecr
    gh -->|SSM Run Command: Nexora-Deploy only| ec2
```

### Security groups

| Group | Inbound | Outbound |
| --- | --- | --- |
| `nexora-alb` | 443 and 80 from `0.0.0.0/0` (80 only redirects) | 8080 to `nexora-app` |
| `nexora-app` (EC2) | 8080 from `nexora-alb` only. **No SSH**: use SSM Session Manager. | 443 to anywhere (Stripe, AWS APIs, SMTP over TLS); 3306 to `nexora-db` |
| `nexora-db` (RDS) | 3306 from `nexora-app` only | none |

The database has no public IP and no route to the internet. The instance has no public IP and no
inbound SSH.

### Files in `infrastructure/aws`

| File | Purpose |
| --- | --- |
| `compose.prod.yml` | Production stack on the instance: ECR images, `prod` profile, S3 storage, `awslogs` logging, read-only non-root containers |
| `deploy.sh` | Rolls out a release: renders secrets into tmpfs, pulls images, waits for health, keeps the previous release for rollback |
| `deploy.conf.example` | Non-secret settings for `deploy.sh` (region, registry, secret name) |
| `proxy/` | Production Nginx image: trusts `X-Forwarded-For` only from the VPC, HSTS on, images only from CloudFront |
| `ssm/nexora-deploy-document.json` | SSM document that can only run `deploy.sh <40-character commit SHA>` |
| `iam/ec2-instance-policy.json` | Instance role: pull the three ECR repositories, read one secret, write `products/*` in the bucket, write one log group |
| `iam/github-oidc-trust-policy.json` | Lets only this repository's `production` environment assume the deploy role |
| `iam/github-deploy-policy.json` | Deploy role: push the three ECR repositories, run `Nexora-Deploy` on one instance |
| `s3/images-bucket-policy.json` | Only CloudFront (OAC) can read `products/*`; plain HTTP is denied |
| `cloudwatch/amazon-cloudwatch-agent.json` | Memory, disk and swap metrics from the instance |

Replace the `<ACCOUNT_ID>`, `<REGION>`, `<INSTANCE_ID>`, `<IMAGES_BUCKET>`, `<DISTRIBUTION_ID>` and
`<GITHUB_OWNER>/<GITHUB_REPO>` placeholders before use.

## 3. Setting it up (you run these)

Use the AWS console or the CLI. These steps create billable resources. Read section 5 for costs first,
and use section 7 to remove everything.

1. **Network.** Create a VPC with two public subnets, two private app subnets and two private database
   subnets across two Availability Zones, plus a NAT gateway and an S3 gateway endpoint. Create the
   three security groups above.
2. **Database.** Create RDS for MySQL 8.4 in a DB subnet group made of the database subnets:
   `db.t4g.micro` to start, storage encryption on, automated backups kept 7 days, deletion protection on,
   no public access, security group `nexora-db`. In a custom parameter group set
   `require_secure_transport = ON`, `character_set_server = utf8mb4` and `time_zone = UTC`. Create
   database `nexora` and a user `nexora` with privileges on that database only. Flyway creates the tables
   on the API's first start.
3. **Images.** Create a private S3 bucket (Block Public Access on, SSE-S3, `BucketOwnerEnforced`). Put a
   CloudFront distribution with Origin Access Control in front of it, then apply
   `s3/images-bucket-policy.json`.
4. **Secret.** In Secrets Manager create `nexora/prod/app`, a JSON object of backend environment
   variables:

   ```json
   {
     "DB_URL": "jdbc:mysql://<rds-endpoint>:3306/nexora?sslMode=REQUIRED&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true",
     "DB_USERNAME": "nexora",
     "DB_PASSWORD": "<generated>",
     "JWT_SECRET": "<openssl rand -base64 48>",
     "FRONTEND_URL": "https://shop.example.com",
     "CORS_ALLOWED_ORIGINS": "https://shop.example.com",
     "STRIPE_SECRET_KEY": "sk_test_...",
     "STRIPE_WEBHOOK_SECRET": "whsec_...",
     "S3_BUCKET": "<images-bucket>",
     "S3_PUBLIC_BASE_URL": "https://<distribution>.cloudfront.net",
     "SMTP_HOST": "email-smtp.<region>.amazonaws.com",
     "SMTP_PORT": "587",
     "SMTP_USERNAME": "<ses-smtp-user>",
     "SMTP_PASSWORD": "<ses-smtp-password>",
     "SMTP_AUTH": "true",
     "SMTP_STARTTLS": "true",
     "MAIL_FROM": "Nexora <no-reply@shop.example.com>"
   }
   ```

   `sslMode=REQUIRED` encrypts the connection. To also verify the server certificate, build a trust store
   from the RDS CA bundle and switch to `sslMode=VERIFY_IDENTITY` with `trustCertificateKeyStoreUrl`.
5. **Registry.** Create ECR repositories `nexora-backend`, `nexora-frontend` and `nexora-proxy`, with
   scan on push, immutable tags, and a lifecycle rule that keeps the last 10 images.
6. **Logs.** Create log group `/nexora/prod` with 30-day retention.
7. **Instance role.** Create a role for EC2 with `iam/ec2-instance-policy.json` plus the AWS managed
   policy `AmazonSSMManagedInstanceCore`.
8. **Instance.** Launch Amazon Linux 2023 (ARM64) on `t4g.small` or larger in a private app subnet:
   no key pair, IMDSv2 required, encrypted 20 GB gp3 root volume, the instance role, security group
   `nexora-app`. Then, through Session Manager:
   - install `docker`, the Docker Compose plugin, `jq` and `amazon-cloudwatch-agent`
   - copy `compose.prod.yml` and `deploy.sh` to `/opt/nexora/`, and `deploy.conf.example` to
     `/opt/nexora/deploy.conf` with your values (root-owned, `chmod 750 deploy.sh`)
   - start the CloudWatch agent with `cloudwatch/amazon-cloudwatch-agent.json`
9. **Load balancer.** Request an ACM certificate for your domain. Create a target group (HTTP 8080,
   health check `/healthz`) with the instance in it, and an ALB in the public subnets with an HTTPS
   listener (TLS 1.2+ policy) plus an HTTP listener that redirects to HTTPS. Point a Route 53 alias
   record at the ALB.
10. **Deploy permissions.** Create the SSM document `Nexora-Deploy` from
    `ssm/nexora-deploy-document.json`. Add GitHub's OIDC identity provider
    (`token.actions.githubusercontent.com`) to IAM, and create the deploy role with
    `iam/github-oidc-trust-policy.json` and `iam/github-deploy-policy.json`.
11. **GitHub.** Create an environment named `production` with required reviewers. Set the repository
    variables listed at the top of [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml). No
    secrets are needed in GitHub.
12. **Stripe.** Add a webhook endpoint `https://<domain>/api/v1/payments/webhook` for the events the API
    handles: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
    `checkout.session.async_payment_failed` and `checkout.session.expired`. Put its signing secret in
    `STRIPE_WEBHOOK_SECRET`. Refunds are issued by the API itself, so no refund events are needed.
13. **First release.** Run the **Deploy** workflow from the Actions tab and approve it. It builds
    multi-arch images (with SBOM and provenance), pushes them to ECR, runs `Nexora-Deploy` on the
    instance, and smoke-tests `/healthz` and `/api/v1/meta/payments`.

The `prod` profile does not seed data. Create the first administrator by registering normally, then
promote that account in the database (`INSERT INTO user_roles ...` with the `ADMIN` role ID), or start
the API once with the `dev` profile against an empty database and remove the demo data afterwards.

## 4. Operations

| Task | How |
| --- | --- |
| Roll back | Run `Nexora-Deploy` with the SHA in `/opt/nexora/previous-release`, or `sudo /opt/nexora/deploy.sh <sha>` in Session Manager |
| Logs | CloudWatch Logs, group `/nexora/prod`, one stream per container. API logs are JSON (ECS); search by `requestId` |
| Secrets rotation | Update `nexora/prod/app`, then redeploy the same SHA. Rotating `JWT_SECRET` signs everyone out |
| Database backups | RDS automated backups (7 days) plus a manual snapshot before risky migrations; restore to a new instance and point `DB_URL` at it |
| Scaling up | Larger instance class first. Running more than one API instance needs shared rate-limit state; see [SECURITY.md](../SECURITY.md) |

**Suggested CloudWatch alarms** (send them to an SNS topic someone watches):

| Alarm | Metric | Threshold |
| --- | --- | --- |
| Site down | ALB `UnHealthyHostCount` | ≥ 1 for 2 minutes |
| Server errors | ALB `HTTPCode_Target_5XX_Count` | > 10 in 5 minutes |
| Slow responses | ALB `TargetResponseTime` p95 | > 1.5 s for 10 minutes |
| Instance health | EC2 `StatusCheckFailed` | ≥ 1 |
| Memory and disk | `Nexora/Host` `mem_used_percent`, `disk used_percent` | > 85% |
| Database | RDS `CPUUtilization` > 80%, `FreeStorageSpace` < 2 GB, `DatabaseConnections` near the pool size (15) | |
| Attacks | Metric filter on audit events `REFRESH_TOKEN_REUSE`, `INVALID_WEBHOOK_SIGNATURE`, `RATE_LIMIT_EXCEEDED` | spikes |

## 5. Cost estimate

Approximate on-demand prices in `us-east-1`, before free-tier credits, for a low-traffic demo. Prices
change, so check the [AWS Pricing Calculator](https://calculator.aws/) before creating anything.

| Item | Budget setup | Hardened setup |
| --- | --- | --- |
| EC2 (`t4g.small` / `t4g.medium`) | ~$12 | ~$25 |
| EBS 20 GB gp3 | ~$2 | ~$2 |
| RDS MySQL (`db.t4g.micro` single-AZ / Multi-AZ) + 20 GB | ~$14 | ~$28 |
| Application Load Balancer (hours + light LCU use) | ~$18 | ~$18 |
| NAT gateway (hours, before data) | none: instance in a public subnet, inbound only from the ALB | ~$33 |
| Public IPv4 addresses ($3.65 each per month) | ~$11 (ALB ×2, instance ×1) | ~$11 (ALB ×2, NAT ×1) |
| S3, CloudFront, ECR, Secrets Manager | ~$2 | ~$2 |
| CloudWatch logs, metrics, alarms | ~$2 | ~$4 |
| Route 53 hosted zone (domain extra) | ~$1 | ~$1 |
| **Total per month** | **≈ $60–65** | **≈ $125** |

Cheaper still: skip the load balancer and terminate TLS on the instance (Caddy or certbot plus an
Elastic IP), which saves about $25 a month but drops the ALB health checks and AWS WAF integration. For
anything public, the hardened column is the recommendation.

## 6. Production checklist

- [ ] `prod` profile, HTTPS only, HSTS on (built into the AWS proxy)
- [ ] Strong unique `JWT_SECRET` and database password, stored only in Secrets Manager
- [ ] RDS: encrypted, private, deletion protection, backups, TLS required
- [ ] S3 bucket private, served through CloudFront OAC
- [ ] No SSH: Session Manager only; IMDSv2 required
- [ ] `production` environment requires a reviewer
- [ ] Alarms subscribed to by a real person
- [ ] AWS WAF on the ALB (managed rule groups plus a rate-based rule) before real traffic
- [ ] Stripe live mode only after Stripe's go-live checklist; webhook restricted to the events you use

## 7. Tearing it down

To stop all charges, delete in this order: the ALB and target group, the EC2 instance, the NAT gateway
and its Elastic IP, the RDS instance (turn off deletion protection first; keep a final snapshot if you
want the data), the CloudFront distribution, the S3 bucket contents and bucket, the ECR repositories,
the Secrets Manager secret (it has a recovery window), the log group, and finally the VPC.
