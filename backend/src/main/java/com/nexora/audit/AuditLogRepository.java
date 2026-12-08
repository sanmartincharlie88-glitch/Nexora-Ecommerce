package com.nexora.audit;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
            select a from AuditLog a
            where (:category is null or a.category = :category)
              and (:action is null or a.action = :action)
              and (:outcome is null or a.outcome = :outcome)
              and (:actor is null or lower(a.actorEmail) like lower(concat('%', :actor, '%')))
              and (:ip is null or a.ipAddress = :ip)
              and a.createdAt >= :from and a.createdAt < :to
            """)
    Page<AuditLog> search(@Param("category") AuditCategory category, @Param("action") AuditAction action,
            @Param("outcome") AuditOutcome outcome, @Param("actor") String actor, @Param("ip") String ip,
            @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);

    long countByActionAndOutcomeAndCreatedAtAfter(AuditAction action, AuditOutcome outcome, Instant after);

    long countByCategoryAndCreatedAtAfter(AuditCategory category, Instant after);

    long countByActionInAndCreatedAtAfter(Collection<AuditAction> actions, Instant after);

    List<AuditLog> findTop20ByActionInAndCreatedAtAfterOrderByCreatedAtDesc(Collection<AuditAction> actions,
            Instant after);

    @Query("""
            select a.ipAddress as ip, count(a) as attempts from AuditLog a
            where a.action = com.nexora.audit.AuditAction.LOGIN
              and a.outcome <> com.nexora.audit.AuditOutcome.SUCCESS
              and a.createdAt >= :after and a.ipAddress is not null
            group by a.ipAddress order by count(a) desc
            """)
    List<IpCount> topFailedLoginIps(@Param("after") Instant after, Pageable pageable);

    @Query(value = """
            select date_format(created_at, '%Y-%m-%d') as day,
                   cast(sum(case when outcome = 'SUCCESS' then 1 else 0 end) as signed) as successes,
                   cast(sum(case when outcome <> 'SUCCESS' then 1 else 0 end) as signed) as failures
            from audit_logs
            where action = 'LOGIN' and created_at >= :after
            group by date_format(created_at, '%Y-%m-%d') order by day
            """, nativeQuery = true)
    List<DailyAuthCount> dailyLoginCounts(@Param("after") Instant after);

    interface IpCount {
        String getIp();

        long getAttempts();
    }

    interface DailyAuthCount {
        /** UTC calendar day, ISO-8601 ({@code yyyy-MM-dd}); formatted in SQL to avoid driver-specific date types. */
        String getDay();

        long getSuccesses();

        long getFailures();
    }
}
