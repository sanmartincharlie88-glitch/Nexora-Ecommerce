package com.nexora;

import com.nexora.common.config.NexoraProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Nexora — Commerce, reimagined.
 *
 * <p>A modular monolith: every top-level package below {@code com.nexora} is a business module
 * (auth, product, order, payment, ...) owning its entities, repositories, services and controllers.
 */
@SpringBootApplication
@EnableAsync
@EnableScheduling
@EnableConfigurationProperties(NexoraProperties.class)
public class NexoraApplication {

    public static void main(String[] args) {
        SpringApplication.run(NexoraApplication.class, args);
    }
}
