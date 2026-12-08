package com.nexora.notification;

import com.nexora.common.config.NexoraProperties;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

/**
 * Sends transactional e-mail asynchronously over SMTP (Mailpit locally, SES/any SMTP in production).
 * Message bodies may contain one-time links, so they are never written to logs; only the subject and a
 * masked recipient are logged.
 */
@Slf4j
@Service
public class EmailService {

    private final ObjectProvider<JavaMailSender> mailSender;
    private final NexoraProperties.Mail properties;

    public EmailService(ObjectProvider<JavaMailSender> mailSender, NexoraProperties properties) {
        this.mailSender = mailSender;
        this.properties = properties.mail();
    }

    @Async
    public void send(String to, String subject, String heading, String bodyText, String actionLabel,
            String actionUrl) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (!properties.enabled() || sender == null) {
            log.info("E-mail delivery disabled; skipped '{}' to {}", subject, mask(to));
            return;
        }
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(properties.from());
            helper.setTo(to);
            helper.setSubject(subject);
            String text = bodyText + (actionUrl != null ? "\n\n" + actionLabel + ": " + actionUrl : "")
                    + "\n\n— Nexora · Commerce, reimagined.";
            helper.setText(text, html(heading, bodyText, actionLabel, actionUrl));
            sender.send(message);
            log.info("Sent e-mail '{}' to {}", subject, mask(to));
        } catch (Exception ex) {
            log.warn("Failed to send e-mail '{}' to {}: {}", subject, mask(to), ex.getClass().getSimpleName());
        }
    }

    private static String html(String heading, String body, String actionLabel, String actionUrl) {
        String button = actionUrl == null ? "" : """
                <p style="margin:32px 0"><a href="%s" style="background:#0F172A;color:#ffffff;padding:12px 24px;\
                border-radius:10px;text-decoration:none;font-weight:600;display:inline-block">%s</a></p>
                <p style="color:#64748B;font-size:13px">If the button does not work, copy this link:<br>%s</p>
                """.formatted(HtmlUtils.htmlEscape(actionUrl), HtmlUtils.htmlEscape(actionLabel),
                HtmlUtils.htmlEscape(actionUrl));
        return """
                <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#F8FAFC;padding:32px">
                  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:40px;\
                border:1px solid #E2E8F0">
                    <div style="font-weight:800;font-size:22px;color:#0F172A;letter-spacing:-0.02em">nexora<span \
                style="color:#6366F1">.</span></div>
                    <h1 style="font-size:20px;color:#111827;margin:28px 0 12px">%s</h1>
                    <p style="color:#334155;line-height:1.6;white-space:pre-line">%s</p>
                    %s
                    <p style="color:#94A3B8;font-size:12px;margin-top:40px">Nexora · Commerce, reimagined.</p>
                  </div>
                </div>
                """.formatted(HtmlUtils.htmlEscape(heading), HtmlUtils.htmlEscape(body), button);
    }

    static String mask(String email) {
        if (email == null || !email.contains("@")) {
            return "***";
        }
        int at = email.indexOf('@');
        return email.charAt(0) + "***" + email.substring(at);
    }
}
