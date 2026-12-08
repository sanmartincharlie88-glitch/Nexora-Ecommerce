import { useReducedMotion } from 'framer-motion'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ShieldAlert } from 'lucide-react'
import { Fragment, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { admin } from '@/api/endpoints'
import type { AuditLog } from '@/api/types'
import { AdminPageHeader, ChartCard, ChartTooltip, DataTable, LegendKey, SearchField, StatTile, TableSkeleton, Td, Th, Toolbar } from '@/components/admin/AdminUI'
import { Pagination } from '@/components/ui/Commerce'
import { Badge, Card, EmptyState, ErrorState } from '@/components/ui/Feedback'
import { Select } from '@/components/ui/Field'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { axisProps } from '@/lib/chart'
import { cn } from '@/lib/cn'
import { formatDateTime, formatNumber, formatPeriod, formatRelative, titleCase } from '@/lib/format'
import { useListParams } from '@/lib/listParams'

const CATEGORIES = ['AUTH', 'ACCOUNT', 'ADMIN', 'SECURITY', 'PAYMENT']
const OUTCOME_TONE = { SUCCESS: 'success', FAILURE: 'danger', BLOCKED: 'warning' } as const

export function AdminSecurityPage() {
  // Recharts animates regardless of OS settings; honour prefers-reduced-motion explicitly.
  const reduceMotion = useReducedMotion()
  useDocumentTitle('Security')
  const [days, setDays] = useState(7)
  const overview = useQuery({ queryKey: ['admin', 'security', days], queryFn: () => admin.securityOverview(days), placeholderData: keepPreviousData })
  const o = overview.data
  const logins = (o?.dailyLogins ?? []).map((d) => ({ ...d, label: formatPeriod(d.date) }))

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Security"
        description="Sign-in activity, blocked requests and the audit trail. IP addresses are shown to admins only."
        actions={
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-auto py-2" aria-label="Time window">
            <option value={1}>Last 24 hours</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </Select>
        }
      />
      {overview.isError ? (
        <ErrorState onRetry={() => void overview.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatTile loading={!o} label="Successful sign-ins" value={o && formatNumber(o.successfulLogins)} />
            <StatTile loading={!o} label="Failed sign-ins" value={o && formatNumber(o.failedLogins)} />
            <StatTile loading={!o} label="Suspicious events" value={o && formatNumber(o.suspiciousEvents)} hint="Token reuse, CSRF, rate limits, bad webhooks" />
            <StatTile loading={!o} label="Admin actions" value={o && formatNumber(o.adminActions)} />
            <StatTile loading={!o} label="Account status changes" value={o && formatNumber(o.accountStatusChanges)} />
          </div>
          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <ChartCard
              title="Sign-ins per day"
              subtitle="Successful vs failed attempts"
              legend={
                <>
                  <LegendKey color="var(--chart-1)" label="Successful" />
                  <LegendKey color="var(--chart-2)" label="Failed" />
                </>
              }
              table={
                <DataTable>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th className="text-right">Successful</Th>
                      <Th className="text-right">Failed</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {logins.map((d) => (
                      <tr key={d.date}>
                        <Td>{d.label}</Td>
                        <Td className="text-right tabular-nums">{d.successes}</Td>
                        <Td className="text-right tabular-nums">{d.failures}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              }
            >
              <div className="h-64" role="img" aria-label="Line chart of successful and failed sign-ins per day">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={logins} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="label" {...axisProps} minTickGap={20} />
                    <YAxis {...axisProps} axisLine={false} width={40} allowDecimals={false} />
                    <Tooltip cursor={{ stroke: 'var(--chart-axis)' }} content={({ active, payload, label }) => <ChartTooltip active={active} payload={payload} label={label} format={(v) => formatNumber(v)} />} />
                    <Line isAnimationActive={!reduceMotion} type="monotone" dataKey="successes" name="Successful" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--nx-surface)' }} />
                    <Line isAnimationActive={!reduceMotion} type="monotone" dataKey="failures" name="Failed" stroke="var(--chart-2)" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--nx-surface)' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
            <Card>
              <h2 className="font-semibold">Top failed sign-in sources</h2>
              {(o?.topFailedLoginIps.length ?? 0) === 0 ? (
                <p className="mt-4 text-sm text-fg-muted">No failed sign-ins in this window.</p>
              ) : (
                <ul className="mt-4 divide-y divide-line text-sm">
                  {o!.topFailedLoginIps.map((ip) => (
                    <li key={ip.ip} className="flex justify-between py-2.5">
                      <span className="font-mono text-xs">{ip.ip}</span>
                      <span className="tabular-nums">{ip.attempts} attempts</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <Card>
            <h2 className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4" /> Recent suspicious events
            </h2>
            {(o?.recentSuspiciousEvents.length ?? 0) === 0 ? (
              <p className="mt-4 text-sm text-fg-muted">Nothing suspicious detected in this window.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {o!.recentSuspiciousEvents.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                    <Badge tone={OUTCOME_TONE[e.outcome]}>{titleCase(e.action)}</Badge>
                    <span className="text-fg-muted">{e.actorEmail ?? 'anonymous'}</span>
                    <span className="font-mono text-xs text-fg-muted">{e.ipAddress}</span>
                    {e.details && <span className="min-w-0 flex-1 truncate text-xs text-fg-subtle">{e.details}</span>}
                    <time className="ml-auto text-xs text-fg-subtle" dateTime={e.createdAt}>
                      {formatRelative(e.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      <AuditLogTable />
    </div>
  )
}

function AuditLogTable() {
  const { get, page, set, setPage } = useListParams()
  const [expanded, setExpanded] = useState<number | null>(null)
  const query = { category: get('category'), outcome: get('outcome'), actor: get('actor'), page }
  const logs = useQuery({ queryKey: ['admin', 'audit', query], queryFn: () => admin.auditLogs(query), placeholderData: keepPreviousData })

  return (
    <Card padded={false}>
      <div className="px-6 pt-6">
        <h2 className="font-semibold">Audit log</h2>
        <p className="text-sm text-fg-muted">Append-only record of security-relevant actions. Secrets and tokens are never logged.</p>
      </div>
      <Toolbar>
        <SearchField key={query.actor} value={query.actor} onChange={(actor) => set({ actor })} placeholder="Filter by actor e-mail" />
        <Select value={query.category} onChange={(e) => set({ category: e.target.value })} className="w-auto py-2" aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {titleCase(c)}
            </option>
          ))}
        </Select>
        <Select value={query.outcome} onChange={(e) => set({ outcome: e.target.value })} className="w-auto py-2" aria-label="Outcome">
          <option value="">Any outcome</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILURE">Failure</option>
          <option value="BLOCKED">Blocked</option>
        </Select>
        <span className="ml-auto text-sm text-fg-muted">{logs.data && `${formatNumber(logs.data.totalElements)} entries`}</span>
      </Toolbar>
      {logs.isPending ? (
        <TableSkeleton cols={5} />
      ) : logs.isError ? (
        <ErrorState onRetry={() => void logs.refetch()} />
      ) : logs.data.content.length === 0 ? (
        <EmptyState title="No audit entries match" />
      ) : (
        <DataTable className={cn(logs.isPlaceholderData && 'opacity-60')}>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Action</Th>
              <Th>Actor</Th>
              <Th>Target</Th>
              <Th>IP</Th>
              <Th>Outcome</Th>
            </tr>
          </thead>
          <tbody>
            {logs.data.content.map((log: AuditLog) => (
              <Fragment key={log.id}>
                <tr
                  className="cursor-pointer hover:bg-subtle/60"
                  onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                  aria-expanded={expanded === log.id}
                >
                  <Td className="whitespace-nowrap text-fg-muted">{formatDateTime(log.createdAt)}</Td>
                  <Td>
                    <span className="font-medium">{titleCase(log.action)}</span>
                    <span className="block text-xs text-fg-muted">{titleCase(log.category)}</span>
                  </Td>
                  <Td className="text-fg-muted">{log.actorEmail ?? (log.actorUserId ? `#${log.actorUserId}` : 'anonymous')}</Td>
                  <Td className="text-fg-muted">{log.targetType ? `${log.targetType} ${log.targetId ?? ''}` : '—'}</Td>
                  <Td className="font-mono text-xs text-fg-muted">{log.ipAddress ?? '—'}</Td>
                  <Td>
                    <Badge tone={OUTCOME_TONE[log.outcome]}>{log.outcome.toLowerCase()}</Badge>
                  </Td>
                </tr>
                {expanded === log.id && (
                  <tr className="bg-subtle/40">
                    <Td colSpan={6} className="text-xs">
                      <dl className="grid gap-2 sm:grid-cols-[8rem_1fr]">
                        <dt className="text-fg-muted">Details</dt>
                        <dd className="break-words">{log.details ?? '—'}</dd>
                        <dt className="text-fg-muted">User agent</dt>
                        <dd className="break-words">{log.userAgent ?? '—'}</dd>
                      </dl>
                    </Td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </DataTable>
      )}
      {logs.data && <Pagination className="py-4" page={logs.data.page} totalPages={logs.data.totalPages} onChange={setPage} />}
    </Card>
  )
}
