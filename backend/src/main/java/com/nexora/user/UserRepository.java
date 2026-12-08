package com.nexora.user;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    @Query("""
            select distinct u from User u left join u.roles r
            where (:q is null or lower(u.email) like lower(concat('%', :q, '%'))
                   or lower(concat(u.firstName, ' ', u.lastName)) like lower(concat('%', :q, '%')))
              and (:enabled is null or u.enabled = :enabled)
              and (:role is null or r.name = :role)
            """)
    Page<User> search(@Param("q") String q, @Param("enabled") Boolean enabled, @Param("role") RoleName role,
            Pageable pageable);

    @Query("select count(distinct u) from User u join u.roles r where r.name = :role")
    long countByRole(@Param("role") RoleName role);

    long countByCreatedAtBetween(Instant from, Instant to);
}
