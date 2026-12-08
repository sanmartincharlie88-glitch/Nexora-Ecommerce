package com.nexora.user;

import com.nexora.common.web.PageResponse;
import com.nexora.security.CurrentUser;
import com.nexora.user.UserDtos.AdminUserDetail;
import com.nexora.user.UserDtos.AdminUserSummary;
import com.nexora.user.UserDtos.UpdateRolesRequest;
import com.nexora.user.UserDtos.UpdateStatusRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin · Customers")
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminUserController {

    private final AdminUserService service;

    @Operation(summary = "Search customers and staff (name/e-mail, role, active flag)")
    @GetMapping
    public PageResponse<AdminUserSummary> search(@RequestParam(required = false) String q,
            @RequestParam(required = false) RoleName role, @RequestParam(required = false) Boolean enabled,
            @RequestParam(required = false) String sort, @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return service.search(q, role, enabled, sort, page, size);
    }

    @GetMapping("/{id}")
    public AdminUserDetail get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "Activate or deactivate an account (deactivation revokes all sessions immediately)")
    @PatchMapping("/{id}/status")
    public AdminUserDetail status(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return service.setEnabled(CurrentUser.id(), id, request.enabled(), request.reason());
    }

    @PostMapping("/{id}/unlock")
    public AdminUserDetail unlock(@PathVariable Long id) {
        return service.unlock(id);
    }

    @Operation(summary = "Replace a user's roles")
    @PutMapping("/{id}/roles")
    public AdminUserDetail roles(@PathVariable Long id, @Valid @RequestBody UpdateRolesRequest request) {
        return service.setRoles(CurrentUser.id(), id, request.roles());
    }
}
