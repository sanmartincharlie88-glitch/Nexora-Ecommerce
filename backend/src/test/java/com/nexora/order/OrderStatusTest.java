package com.nexora.order;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

import static org.assertj.core.api.Assertions.assertThat;

class OrderStatusTest {

    @ParameterizedTest(name = "{0} -> {1} allowed={2}")
    @CsvSource({
            "PENDING, PAID, true", "PENDING, CANCELLED, true", "PENDING, SHIPPED, false",
            "PAID, PROCESSING, true", "PAID, REFUNDED, true", "PAID, PENDING, false",
            "PROCESSING, SHIPPED, true", "SHIPPED, DELIVERED, true", "SHIPPED, CANCELLED, false",
            "DELIVERED, REFUNDED, true", "DELIVERED, SHIPPED, false"})
    void transitions(OrderStatus from, OrderStatus to, boolean allowed) {
        assertThat(from.canTransitionTo(to)).isEqualTo(allowed);
    }

    @ParameterizedTest
    @EnumSource(value = OrderStatus.class, names = {"CANCELLED", "REFUNDED"})
    void terminalStatesAllowNothing(OrderStatus terminal) {
        for (OrderStatus target : OrderStatus.values()) {
            assertThat(terminal.canTransitionTo(target)).as("%s -> %s", terminal, target).isFalse();
        }
    }

    @Test
    void adminsCannotManuallyMarkPaidOrRefund() {
        // Money-moving transitions go through Stripe (webhook / refund API), never a status dropdown.
        assertThat(OrderStatus.PENDING.canManuallyTransitionTo(OrderStatus.PAID)).isFalse();
        assertThat(OrderStatus.DELIVERED.canManuallyTransitionTo(OrderStatus.REFUNDED)).isFalse();
        assertThat(OrderStatus.PAID.canManuallyTransitionTo(OrderStatus.CANCELLED)).isFalse();
        assertThat(OrderStatus.PAID.canManuallyTransitionTo(OrderStatus.PROCESSING)).isTrue();
        assertThat(OrderStatus.PENDING.canManuallyTransitionTo(OrderStatus.CANCELLED)).isTrue();
    }

    @Test
    void manualTransitionsAreASubsetOfValidTransitions() {
        for (OrderStatus from : OrderStatus.values()) {
            for (OrderStatus to : from.manualTargets()) {
                assertThat(from.canTransitionTo(to)).as("%s -> %s", from, to).isTrue();
            }
        }
    }

    @Test
    void revenueStatusesArePaidStates() {
        assertThat(OrderStatus.REVENUE).allMatch(OrderStatus::isPaidState);
        assertThat(OrderStatus.PENDING.isPaidState()).isFalse();
        assertThat(OrderStatus.CANCELLED.isPaidState()).isFalse();
    }
}
