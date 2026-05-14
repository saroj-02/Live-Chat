import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    image: v.string(),
    about: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    email: v.optional(v.string()),
    online: v.boolean(),
  }).index("by_clerk", ["clerkId"]),

  friendRequests: defineTable({
    sender: v.id("users"),
    receiver: v.id("users"),
    status: v.string(), // "pending" | "accepted" | "rejected"
    createdAt: v.number(),
  }).index("by_receiver_status", ["receiver", "status"])
    .index("by_sender", ["sender"])
    .index("by_sender_status", ["sender", "status"])
    .index("by_sender_receiver", ["sender", "receiver"]),

  conversations: defineTable({
    isGroup: v.boolean(),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    description: v.optional(v.string()),
    members: v.array(v.id("users")),
    lastMessage: v.optional(v.string()),
    lastMessageAt: v.optional(v.number()),
    lastMessageSender: v.optional(v.id("users")),
  }).index("by_lastMessageAt", ["lastMessageAt"]),

  messages: defineTable({
    conversationId: v.id("conversations"),
    sender: v.id("users"),
    content: v.string(),
    isSystem: v.optional(v.boolean()),
    deleted: v.boolean(),
    createdAt: v.number(),
  }).index("by_conversation", ["conversationId"])
    .index("by_createdAt", ["createdAt"]),

  conversationReadStatus: defineTable({
    conversationId: v.id("conversations"),
    userId: v.id("users"),
    lastReadMessageId: v.optional(v.id("messages")),
    unreadCount: v.number(),
  }).index("by_conversation_user", ["conversationId", "userId"]),

  typingStatus: defineTable({
    conversationId: v.id("conversations"),
    userId: v.id("users"),
    isTyping: v.boolean(),
    lastTypingAt: v.number(),
  }).index("by_conversation", ["conversationId"]),

  reactions: defineTable({
    messageId: v.id("messages"),
    userId: v.id("users"),
    emoji: v.string(),
  }).index("by_message", ["messageId"]),

  calls: defineTable({
    callerId: v.id("users"),
    receiverId: v.optional(v.id("users")),
    conversationId: v.optional(v.id("conversations")),
    type: v.string(), // "voice" | "video"
    status: v.string(), // "ringing" | "accepted" | "ended" | "missed" | "rejected"
    signalDataOffer: v.optional(v.string()), // Initial WebRTC SDP offer
    signalDataAnswer: v.optional(v.string()), // Recipient's WebRTC SDP answer
    callerMuted: v.optional(v.boolean()),
    callerVideoOff: v.optional(v.boolean()),
    receiverMuted: v.optional(v.boolean()),
    receiverVideoOff: v.optional(v.boolean()),
    createdAt: v.number(),
  }).index("by_receiver_status", ["receiverId", "status"])
    .index("by_caller_status", ["callerId", "status"]),

  callSignals: defineTable({
    callId: v.id("calls"),
    userId: v.id("users"),
    type: v.string(), // "offer" | "answer" | "ice-candidate"
    data: v.string(), // JSON string for the description/candidate
    toUserId: v.optional(v.id("users")), // Targeted peer in conferencing
    createdAt: v.number(),
  }).index("by_call", ["callId"]),
});
