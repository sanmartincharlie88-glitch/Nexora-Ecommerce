package com.nexora.notification;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Newsletter")
@RestController
@RequestMapping("/api/v1/newsletter")
@RequiredArgsConstructor
public class NewsletterController {

    private final NewsletterSubscriberRepository repository;
    private final Clock clock;

    /** Always answers 202 with the same body so the endpoint cannot be used to enumerate subscribers. */
    @Operation(summary = "Subscribe an e-mail address to the Nexora newsletter")
    @PostMapping("/subscribe")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Transactional
    public Map<String, String> subscribe(@Valid @RequestBody SubscribeRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        NewsletterSubscriber subscriber = repository.findByEmailIgnoreCase(email).orElseGet(() -> {
            NewsletterSubscriber s = new NewsletterSubscriber();
            s.setEmail(email);
            return s;
        });
        if (subscriber.getId() == null || subscriber.getUnsubscribedAt() != null) {
            subscriber.setSubscribedAt(Instant.now(clock));
            subscriber.setUnsubscribedAt(null);
            repository.save(subscriber);
        }
        return Map.of("message", "Thanks for subscribing! Look out for our next edition.");
    }

    public record SubscribeRequest(@NotBlank @Email @Size(max = 254) String email) {
    }
}
