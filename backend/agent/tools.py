from google.genai import types

BUSINESS_ACTION_TOOLS = [
    types.Tool(
        function_declarations=[
            types.FunctionDeclaration(
                name="message_fulfillment_team",
                description="Send a message to the fulfillment team about this order.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={"message": types.Schema(type=types.Type.STRING)},
                    required=["message"]
                )
            ),
            types.FunctionDeclaration(
                name="message_payments_team",
                description="Send a message to the payments team about this order.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={"message": types.Schema(type=types.Type.STRING)},
                    required=["message"]
                )
            ),
            types.FunctionDeclaration(
                name="message_logistics_team",
                description="Send a message to the logistics team about this order.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={"message": types.Schema(type=types.Type.STRING)},
                    required=["message"]
                )
            ),
            types.FunctionDeclaration(
                name="message_customer",
                description="Send a message to the customer about their order.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={
                        "message": types.Schema(type=types.Type.STRING),
                        "urgency": types.Schema(type=types.Type.STRING, enum=["low", "medium", "high"])
                    },
                    required=["message"]
                )
            ),
            types.FunctionDeclaration(
                name="create_internal_note",
                description="Create an internal note for this order run.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={"note": types.Schema(type=types.Type.STRING)},
                    required=["note"]
                )
            ),
            types.FunctionDeclaration(
                name="set_wake_up",
                description="Schedule the next wake-up. ALWAYS call this at the end of every reasoning cycle.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={
                        "minutes_from_now": types.Schema(type=types.Type.INTEGER, description="Minutes until next scheduled wake-up. Use 0 to wait for events only."),
                        "reason": types.Schema(type=types.Type.STRING, description="Why you are waking up at this time")
                    },
                    required=["minutes_from_now", "reason"]
                )
            ),
            types.FunctionDeclaration(
                name="update_state",
                description="Update your understanding of the order. ALWAYS call this at the end of every reasoning cycle.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={
                        "order_status": types.Schema(type=types.Type.STRING),
                        "risk_level": types.Schema(type=types.Type.STRING, enum=["low", "medium", "high", "critical"]),
                        "reasoning_summary": types.Schema(type=types.Type.STRING, description="Your full reasoning for this wake-up cycle"),
                        "next_action_hint": types.Schema(type=types.Type.STRING)
                    },
                    required=["order_status", "risk_level", "reasoning_summary"]
                )
            )
        ]
    )
]
