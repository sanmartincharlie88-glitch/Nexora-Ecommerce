package com.nexora.audit;

/** Catalogue of audited actions. Names are persisted, so only ever append to this list. */
public enum AuditAction {
    // Authentication
    REGISTER(AuditCategory.AUTH),
    LOGIN(AuditCategory.AUTH),
    LOGOUT(AuditCategory.AUTH),
    TOKEN_REFRESH(AuditCategory.AUTH),
    ACCOUNT_LOCKED(AuditCategory.SECURITY),
    EMAIL_VERIFIED(AuditCategory.ACCOUNT),
    PASSWORD_RESET_REQUESTED(AuditCategory.ACCOUNT),
    PASSWORD_RESET_COMPLETED(AuditCategory.ACCOUNT),
    PASSWORD_CHANGED(AuditCategory.ACCOUNT),
    PROFILE_UPDATED(AuditCategory.ACCOUNT),
    // Suspicious-activity indicators
    REFRESH_TOKEN_REUSE(AuditCategory.SECURITY),
    RATE_LIMIT_EXCEEDED(AuditCategory.SECURITY),
    ACCESS_DENIED(AuditCategory.SECURITY),
    INVALID_WEBHOOK_SIGNATURE(AuditCategory.SECURITY),
    PAYMENT_AMOUNT_MISMATCH(AuditCategory.SECURITY),
    CSRF_REJECTED(AuditCategory.SECURITY),
    // Administrative actions
    ACCOUNT_STATUS_CHANGED(AuditCategory.ADMIN),
    ROLES_CHANGED(AuditCategory.ADMIN),
    PRODUCT_CREATED(AuditCategory.ADMIN),
    PRODUCT_UPDATED(AuditCategory.ADMIN),
    PRODUCT_ARCHIVED(AuditCategory.ADMIN),
    PRODUCT_DELETED(AuditCategory.ADMIN),
    PRODUCT_IMAGE_UPLOADED(AuditCategory.ADMIN),
    CATEGORY_CHANGED(AuditCategory.ADMIN),
    INVENTORY_ADJUSTED(AuditCategory.ADMIN),
    ORDER_STATUS_CHANGED(AuditCategory.ADMIN),
    ORDER_SHIPPING_UPDATED(AuditCategory.ADMIN),
    COUPON_CHANGED(AuditCategory.ADMIN),
    REFUND_ISSUED(AuditCategory.PAYMENT),
    // Payments
    PAYMENT_SUCCEEDED(AuditCategory.PAYMENT),
    PAYMENT_FAILED(AuditCategory.PAYMENT),
    DUPLICATE_PAYMENT_REFUNDED(AuditCategory.PAYMENT);

    private final AuditCategory category;

    AuditAction(AuditCategory category) {
        this.category = category;
    }

    public AuditCategory category() {
        return category;
    }
}
