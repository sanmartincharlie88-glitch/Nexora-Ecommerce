package com.nexora.notification;

import com.nexora.common.config.NexoraProperties;
import com.nexora.user.User;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates in-app notifications and sends the matching e-mail when the user's preferences allow it. */
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository repository;
    private final EmailService emailService;
    private final NexoraProperties properties;
    private final Clock clock;

    @Transactional
    public void notifyOrderUpdate(User user, NotificationType type, String title, String message, String orderPath) {
        save(user.getId(), type, title, message, orderPath);
        if (user.isNotifyOrderUpdates()) {
            emailService.send(user.getEmail(), title, title, "Hi " + user.getFirstName() + ",\n\n" + message,
                    "View order", properties.frontendUrl() + orderPath);
        }
    }

    @Transactional
    public void notifySecurity(User user, String title, String message) {
        save(user.getId(), NotificationType.SECURITY, title, message, "/account/security");
        if (user.isNotifySecurityAlerts()) {
            emailService.send(user.getEmail(), title, title, "Hi " + user.getFirstName() + ",\n\n" + message
                    + "\n\nIf this wasn't you, reset your password immediately.", null, null);
        }
    }

    @Transactional
    public void save(Long userId, NotificationType type, String title, String message, String link) {
        Notification n = new Notification();
        n.setUserId(userId);
        n.setType(type);
        n.setTitle(title);
        n.setMessage(message.length() > 500 ? message.substring(0, 500) : message);
        n.setLink(link);
        n.setCreatedAt(Instant.now(clock));
        repository.save(n);
    }
}
