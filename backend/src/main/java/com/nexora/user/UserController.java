package com.nexora.user;

import com.nexora.auth.AuthDtos.AuthResponse;
import com.nexora.auth.AuthService;
import com.nexora.auth.RefreshCookies;
import com.nexora.common.web.ClientInfo;
import com.nexora.security.CurrentUser;
import com.nexora.user.UserDtos.AddressDto;
import com.nexora.user.UserDtos.AddressRequest;
import com.nexora.user.UserDtos.ChangePasswordRequest;
import com.nexora.user.UserDtos.NotificationPreferencesRequest;
import com.nexora.user.UserDtos.UpdateProfileRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Account")
@RestController
@RequestMapping("/api/v1/users/me")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AuthService authService;
    private final RefreshCookies cookies;

    @Operation(summary = "Get the signed-in user's profile")
    @GetMapping
    public UserDto me() {
        return userService.me(CurrentUser.id());
    }

    @Operation(summary = "Update name and phone number")
    @PutMapping
    public UserDto updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return userService.updateProfile(CurrentUser.id(), request);
    }

    @Operation(summary = "Change password; revokes all other sessions and returns a fresh one")
    @PutMapping("/password")
    public ResponseEntity<AuthResponse> changePassword(@Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest http) {
        AuthService.Session session = authService.changePassword(CurrentUser.id(), request.currentPassword(),
                request.newPassword(), ClientInfo.from(http));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.issue(session.refreshToken()).toString())
                .body(session.response());
    }

    @Operation(summary = "Update e-mail notification preferences")
    @PutMapping("/notification-preferences")
    public UserDto updatePreferences(@Valid @RequestBody NotificationPreferencesRequest request) {
        return userService.updatePreferences(CurrentUser.id(), request);
    }

    @GetMapping("/addresses")
    public List<AddressDto> addresses() {
        return userService.listAddresses(CurrentUser.id());
    }

    @PostMapping("/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    public AddressDto createAddress(@Valid @RequestBody AddressRequest request) {
        return userService.createAddress(CurrentUser.id(), request);
    }

    @PutMapping("/addresses/{id}")
    public AddressDto updateAddress(@PathVariable Long id, @Valid @RequestBody AddressRequest request) {
        return userService.updateAddress(CurrentUser.id(), id, request);
    }

    @PatchMapping("/addresses/{id}/default")
    public AddressDto setDefault(@PathVariable Long id) {
        return userService.setDefault(CurrentUser.id(), id);
    }

    @DeleteMapping("/addresses/{id}")
    public ResponseEntity<Void> deleteAddress(@PathVariable Long id) {
        userService.deleteAddress(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }
}
