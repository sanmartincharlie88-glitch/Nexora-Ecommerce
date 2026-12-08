package com.nexora.notification;

import com.nexora.common.exception.ApiException;
import com.nexora.common.web.PageResponse;
import com.nexora.common.web.Pagination;
import com.nexora.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Notifications")
@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository repository;
    private final Clock clock;

    @Operation(summary = "List the current user's notifications, newest first")
    @GetMapping
    @Transactional(readOnly = true)
    public PageResponse<NotificationDto> list(@RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return PageResponse.from(repository.findByUserIdOrderByCreatedAtDesc(CurrentUser.id(),
                Pagination.of(page, size, null)), NotificationDto::from);
    }

    @GetMapping("/unread-count")
    @Transactional(readOnly = true)
    public Map<String, Long> unreadCount() {
        return Map.of("count", repository.countByUserIdAndReadAtIsNull(CurrentUser.id()));
    }

    @PatchMapping("/{id}/read")
    @Transactional
    public NotificationDto markRead(@PathVariable Long id) {
        Notification n = repository.findByIdAndUserId(id, CurrentUser.id())
                .orElseThrow(() -> ApiException.notFound("Notification"));
        if (n.getReadAt() == null) {
            n.setReadAt(Instant.now(clock));
        }
        return NotificationDto.from(n);
    }

    @PostMapping("/read-all")
    @Transactional
    public ResponseEntity<Void> markAllRead() {
        repository.markAllRead(CurrentUser.id(), Instant.now(clock));
        return ResponseEntity.noContent().build();
    }
}
