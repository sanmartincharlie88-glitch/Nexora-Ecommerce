package com.nexora.common.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.web.config.EnableSpringDataWebSupport;

@Configuration
@EnableSpringDataWebSupport(pageSerializationMode = EnableSpringDataWebSupport.PageSerializationMode.VIA_DTO)
public class CoreConfig {

    /** A single UTC clock injected everywhere so time-dependent logic is testable. */
    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }
}
