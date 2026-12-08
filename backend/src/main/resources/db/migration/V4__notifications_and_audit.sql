-- =====================================================================
-- Nexora V4: in-app notifications, newsletter and the security audit log
-- =====================================================================

CREATE TABLE notifications (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    user_id    BIGINT       NOT NULL,
    type       VARCHAR(32)  NOT NULL,
    title      VARCHAR(140) NOT NULL,
    message    VARCHAR(500) NOT NULL,
    link       VARCHAR(255) NULL,
    read_at    DATETIME(6)  NULL,
    created_at DATETIME(6)  NOT NULL,
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_notifications_user_created (user_id, created_at),
    INDEX idx_notifications_user_read (user_id, read_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE newsletter_subscribers (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    email           VARCHAR(254) NOT NULL,
    subscribed_at   DATETIME(6)  NOT NULL,
    unsubscribed_at DATETIME(6)  NULL,
    CONSTRAINT pk_newsletter_subscribers PRIMARY KEY (id),
    CONSTRAINT uk_newsletter_email UNIQUE (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- Append-only security audit trail. No foreign key on actor so records outlive accounts.
-- Never stores passwords, tokens, card data or secrets.
CREATE TABLE audit_logs (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    category      VARCHAR(16)   NOT NULL,
    action        VARCHAR(64)   NOT NULL,
    outcome       VARCHAR(16)   NOT NULL,
    actor_user_id BIGINT        NULL,
    actor_email   VARCHAR(254)  NULL,
    target_type   VARCHAR(64)   NULL,
    target_id     VARCHAR(64)   NULL,
    ip_address    VARCHAR(45)   NULL,
    user_agent    VARCHAR(255)  NULL,
    details       VARCHAR(1000) NULL,
    created_at    DATETIME(6)   NOT NULL,
    CONSTRAINT pk_audit_logs PRIMARY KEY (id),
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_category_created (category, created_at),
    INDEX idx_audit_action_created (action, created_at),
    INDEX idx_audit_actor (actor_user_id, created_at),
    INDEX idx_audit_ip_created (ip_address, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
