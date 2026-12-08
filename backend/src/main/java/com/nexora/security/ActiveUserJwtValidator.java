package com.nexora.security;

import java.util.List;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

/** Rejects tokens for deleted/disabled users, or tokens asserting roles the user no longer holds. */
public class ActiveUserJwtValidator implements OAuth2TokenValidator<Jwt> {

    private static final OAuth2Error INACTIVE = new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN,
            "The account is inactive or its permissions changed", null);

    private final UserStatusCache cache;

    public ActiveUserJwtValidator(UserStatusCache cache) {
        this.cache = cache;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt token) {
        Long userId;
        try {
            userId = Long.valueOf(token.getSubject());
        } catch (NumberFormatException e) {
            return OAuth2TokenValidatorResult.failure(INACTIVE);
        }
        UserStatusCache.Status status = cache.get(userId);
        List<String> claimedRoles = token.getClaimAsStringList("roles");
        if (!status.exists() || !status.enabled()
                || (claimedRoles != null && !status.roles().containsAll(claimedRoles))) {
            return OAuth2TokenValidatorResult.failure(INACTIVE);
        }
        return OAuth2TokenValidatorResult.success();
    }
}
