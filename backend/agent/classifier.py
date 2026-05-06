# Rule-based event classifier — fast, cheap, predictable for known event types
#
# Design decision: Use a deterministic rule engine rather than an LLM classifier.
# Rationale:
#   - Zero latency, zero cost per classification
#   - Fully predictable behavior for known event types
#   - Aggression level provides sufficient knob for customization
#   - Unknown events escalate safely (wake agent for review)

HIGH_IMPORTANCE_EVENTS = frozenset({
    "order_created",
    "payment_confirmed",
    "payment_failed",
    "shipment_created",
    "shipment_delayed",
    "refund_requested",
})

MEDIUM_IMPORTANCE_EVENTS = frozenset({
    "customer_message_received",
    "no_update_for_n_hours",
})

TERMINAL_EVENTS = frozenset({"delivered"})

ALL_KNOWN_EVENTS = HIGH_IMPORTANCE_EVENTS | MEDIUM_IMPORTANCE_EVENTS | TERMINAL_EVENTS

VALID_EVENTS = ALL_KNOWN_EVENTS  # Exported for validation in events router


def classify_event(event_type: str, aggression_level: str = "medium") -> dict:
    """
    Classify an incoming event to determine if the agent should wake up.

    Classification logic:
    - HIGH importance events → always wake (regardless of aggression)
    - MEDIUM importance events → wake on medium/high aggression only
    - TERMINAL events → always wake (system handles completion)
    - UNKNOWN events → wake on medium/high aggression (unknown-event escalation)

    Returns: {
        "should_wake": bool,
        "is_terminal": bool,
        "is_known": bool,
        "importance": str,
        "reason": str
    }
    """
    is_terminal = event_type in TERMINAL_EVENTS
    is_high = event_type in HIGH_IMPORTANCE_EVENTS
    is_medium = event_type in MEDIUM_IMPORTANCE_EVENTS
    is_known = event_type in ALL_KNOWN_EVENTS

    # Determine importance level
    if is_terminal:
        importance = "TERMINAL"
    elif is_high:
        importance = "HIGH"
    elif is_medium:
        importance = "MEDIUM"
    elif not is_known:
        importance = "UNKNOWN"
    else:
        importance = "LOW"

    # Determine wake behavior based on aggression
    if is_terminal or is_high:
        should_wake = True
    elif aggression_level == "high":
        should_wake = True  # Wake on everything
    elif aggression_level == "medium":
        should_wake = is_medium or not is_known  # Wake on medium + unknown events
    else:  # low
        should_wake = False  # Only wake on high + terminal

    return {
        "should_wake": should_wake or is_terminal,
        "is_terminal": is_terminal,
        "is_known": is_known,
        "importance": importance,
        "reason": (
            f"'{event_type}' → importance={importance}, aggression={aggression_level}, "
            f"wake={should_wake or is_terminal}"
            + ("" if is_known else " [UNKNOWN EVENT — escalating]")
        ),
    }
