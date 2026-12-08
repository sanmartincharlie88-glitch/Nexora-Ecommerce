package com.nexora.security;

import com.nexora.common.config.NexoraProperties;
import com.nexora.user.User;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

/** Issues short-lived HS256 access tokens. Refresh tokens are opaque and handled by the auth module. */
@Service
public class JwtService {

    public static final String AUDIENCE = "nexora-api";

    private final JwtEncoder encoder;
    private final NexoraProperties.Security properties;
    private final Clock clock;

    public JwtService(JwtEncoder encoder, NexoraProperties properties, Clock clock) {
        this.encoder = encoder;
        this.properties = properties.security();
        this.clock = clock;
    }

    public IssuedToken issueAccessToken(User user) {
        Instant now = Instant.now(clock);
        Instant expiresAt = now.plus(properties.accessTokenTtl());
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(properties.jwtIssuer())
                .audience(List.of(AUDIENCE))
                .subject(String.valueOf(user.getId()))
                .issuedAt(now)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .claim("email", user.getEmail())
                .claim("roles", List.copyOf(user.roleNames()))
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new IssuedToken(token, expiresAt, properties.accessTokenTtl().toSeconds());
    }

    public record IssuedToken(String value, Instant expiresAt, long expiresInSeconds) {
    }
}
