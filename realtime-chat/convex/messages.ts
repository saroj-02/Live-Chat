import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const sendMessage = mutation({
  args: {
    conversationId: v.id("conversations"),
    content: v.string(),
    clerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) {
      throw new Error("Unauthorized");
    }

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      throw new Error("User not found");
    }

    const messageId = await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      sender: currentUser._id,
      content: args.content,
      deleted: false,
      createdAt: Date.now(),
    });

    // Update conversation's last message
    const conversation = await ctx.db.get(args.conversationId);
    if (conversation) {
      await ctx.db.patch(args.conversationId, {
        lastMessage: args.content,
        lastMessageAt: Date.now(),
        lastMessageSender: currentUser._id,
      });
    }

    // Increment unread count for other members
    if (conversation) {
      for (const memberId of conversation.members) {
        if (memberId.toString() !== currentUser._id.toString()) {
          const existing = await ctx.db
            .query("conversationReadStatus")
            .withIndex("by_conversation_user", (q) => 
              q.eq("conversationId", args.conversationId).eq("userId", memberId)
            )
            .unique();

          if (existing) {
            await ctx.db.patch(existing._id, {
              unreadCount: existing.unreadCount + 1,
            });
          } else {
            await ctx.db.insert("conversationReadStatus", {
              conversationId: args.conversationId,
              userId: memberId,
              unreadCount: 1,
            });
          }
        }
      }
    }

    return messageId;
  },
});

export const getMessages = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
      .order("asc")
      .collect();

    return messages;
  },
});

export const getLastMessage = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
      .order("desc")
      .take(1);

    return messages.length > 0 ? messages[0] : null;
  },
});
