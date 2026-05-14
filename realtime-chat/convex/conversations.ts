// Forced sync to ensure all mutations are public and exported correctly.
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const createConversation = mutation({
  args: {
    memberIds: v.array(v.id("users")),
    isGroup: v.boolean(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const conversationId = await ctx.db.insert("conversations", {
      members: args.memberIds,
      isGroup: args.isGroup,
      name: args.name,
    });

    return conversationId;
  },
});

export const getMyConversations = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = args.clerkId || identity?.subject;

    if (!currentClerkId) {
      return [{
        _id: "error-no-identity" as any,
        isGroup: false,
        name: "Login Error: Not Authenticated",
        lastMessage: "Please log in again",
        lastMessageAt: Date.now(),
        isVirtual: true,
      } as any];
    }

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      console.log("DEBUG: currentUser not found for clerkId", currentClerkId);
      return [{
        _id: "error-no-user" as any,
        isGroup: false,
        name: "Login Error: User Not Found",
        lastMessage: "Please refresh or re-sync account",
        lastMessageAt: Date.now(),
        isVirtual: true,
      } as any];
    }

    const conversations = await ctx.db.query("conversations").collect();
    
    // Filter to only include conversations where current user is a member
    const myConversations = conversations.filter((conv) => 
      conv.members.some(id => id.toString() === currentUser._id.toString())
    );

    // Get only accepted friends
    const sentRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_sender_status", (q) =>
        q.eq("sender", currentUser._id).eq("status", "accepted")
      )
      .collect();

    const receivedRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiver_status", (q) =>
        q.eq("receiver", currentUser._id).eq("status", "accepted")
      )
      .collect();

    const friendIds = new Set<string>();
    for (const req of sentRequests) friendIds.add(req.receiver.toString());
    for (const req of receivedRequests) friendIds.add(req.sender.toString());

    // Enrich conversations with other user details
    const result: any[] = [];
    
    // Process existing active conversations
    for (const conv of myConversations) {
      if (!conv.isGroup) {
        const otherMemberId = conv.members.find(m => m.toString() !== currentUser._id.toString());
        if (otherMemberId) {
          const otherUser = await ctx.db.get(otherMemberId);
          if (otherUser) {
            result.push({
              ...conv,
              otherUser,
            });
          }
        }
      } else {
        result.push(conv);
      }
    }

    // Process all accepted friends as virtual chats ONLY if no private chat already exists
    for (const friendIdStr of friendIds) {
      const hasPrivateChat = myConversations.some(conv => 
        !conv.isGroup && conv.members.some(m => m.toString() === friendIdStr)
      );
      
      if (!hasPrivateChat) {
        const friend = await ctx.db.get(friendIdStr as any);
        if (friend) {
          result.push({
            _id: `virtual_${friend._id}` as any,
            isGroup: false,
            members: [currentUser._id, friend._id],
            lastMessage: "",
            lastMessageAt: 0,
            isVirtual: true,
            otherUser: friend,
          });
        }
      }
    }

    // Sort by last message time (most recent first)
    // For those without a message, they will naturally be at the bottom (lastMessageAt: 0)
    return result.sort((a, b) => {
      const aTime = a.lastMessageAt || 0;
      const bTime = b.lastMessageAt || 0;
      return bTime - aTime;
    });
  },
});

export const getConversations = query({
  args: {},
  handler: async (ctx) => {
    const conversations = await ctx.db.query("conversations").collect();
    return conversations;
  },
});

export const getConversationById = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.conversationId);
  },
});

export const getOrCreateConversation = mutation({
  args: {
    otherUserId: v.id("users"),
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

    console.log("Checking if users are friends...");
    const sentRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_sender_status", (q) =>
        q.eq("sender", currentUser._id).eq("status", "accepted")
      )
      .collect();

    const receivedRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiver_status", (q) =>
        q.eq("receiver", currentUser._id).eq("status", "accepted")
      )
      .collect();

    const isFriend = sentRequests.some(req => req.receiver.toString() === args.otherUserId.toString()) ||
                     receivedRequests.some(req => req.sender.toString() === args.otherUserId.toString());

    if (!isFriend) {
      throw new Error("You must be friends to start a conversation");
    }

    console.log("Checking for existing conversation...");

    const allConversations = await ctx.db
      .query("conversations")
      .filter((q) => q.eq(q.field("isGroup"), false))
      .collect();

    const existing = allConversations.find((conv) => {
      const memberIds = conv.members.map(m => m.toString());
      return memberIds.includes(currentUser._id.toString()) && 
             memberIds.includes(args.otherUserId.toString());
    });

    if (existing) {
      console.log("Conversation already exists:", existing._id);
      return existing._id;
    }

    const conversationId = await ctx.db.insert("conversations", {
      members: [currentUser._id, args.otherUserId],
      isGroup: false,
    });

    console.log("Created new conversation:", conversationId);
    return conversationId;
  },
});

export const updateLastMessage = mutation({
  args: {
    conversationId: v.id("conversations"),
    message: v.string(),
    senderId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.conversationId, {
      lastMessage: args.message,
      lastMessageAt: Date.now(),
      lastMessageSender: args.senderId,
    });
  },
});

export const getUnreadCount = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return 0;

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return 0;

    const readStatus = await ctx.db
      .query("conversationReadStatus")
      .withIndex("by_conversation_user", (q) => 
        q.eq("conversationId", args.conversationId).eq("userId", currentUser._id)
      )
      .unique();

    if (!readStatus) return 0;
    return readStatus.unreadCount;
  },
});

export const markAsRead = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return;

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return;

    // Get the latest message in this conversation
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", args.conversationId))
      .order("desc")
      .take(1);

    const lastMessageId = messages.length > 0 ? messages[0]._id : undefined;

    // Check if read status exists
    const existing = await ctx.db
      .query("conversationReadStatus")
      .withIndex("by_conversation_user", (q) => 
        q.eq("conversationId", args.conversationId).eq("userId", currentUser._id)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        lastReadMessageId: lastMessageId,
        unreadCount: 0,
      });
    } else {
      await ctx.db.insert("conversationReadStatus", {
        conversationId: args.conversationId,
        userId: currentUser._id,
        lastReadMessageId: lastMessageId,
        unreadCount: 0,
      });
    }
  },
});

export const incrementUnreadCount = mutation({
  args: {
    conversationId: v.id("conversations"),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("conversationReadStatus")
      .withIndex("by_conversation_user", (q) => 
        q.eq("conversationId", args.conversationId).eq("userId", args.userId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        unreadCount: existing.unreadCount + 1,
      });
    } else {
      await ctx.db.insert("conversationReadStatus", {
        conversationId: args.conversationId,
        userId: args.userId,
        unreadCount: 1,
      });
    }
  },
});

export const setTypingStatus = mutation({
  args: {
    conversationId: v.id("conversations"),
    isTyping: v.boolean(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return;

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return;

    const existing = await ctx.db
      .query("typingStatus")
      .filter((q) => 
        q.and(
          q.eq(q.field("conversationId"), args.conversationId),
          q.eq(q.field("userId"), currentUser._id)
        )
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        isTyping: args.isTyping,
        lastTypingAt: Date.now(),
      });
    } else {
      await ctx.db.insert("typingStatus", {
        conversationId: args.conversationId,
        userId: currentUser._id,
        isTyping: args.isTyping,
        lastTypingAt: Date.now(),
      });
    }
  },
});

export const getTypingUsers = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const typingRecords = await ctx.db
      .query("typingStatus")
      .filter((q) => q.eq(q.field("conversationId"), args.conversationId))
      .collect();

    // Filter out current user and get typing users
    const typingUsers = typingRecords.filter((t) => {
      if (currentUser && t.userId.toString() === currentUser._id.toString()) return false;
      if (!t.isTyping) return false;
      // Only consider typing if within last 3 seconds
      if (Date.now() - t.lastTypingAt > 3000) return false;
      return true;
    });

    // Get user details
    const users = await Promise.all(
      typingRecords.map(async (t) => {
        return await ctx.db.get(t.userId);
      })
    );

    return users.filter((u) => u !== null);
  },
});
export const createGroup = mutation({
  args: {
    name: v.string(),
    memberIds: v.array(v.id("users")),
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

    // Add current user to members if not already there
    const allMemberIds = [...args.memberIds];
    if (!allMemberIds.map(id => id.toString()).includes(currentUser._id.toString())) {
      allMemberIds.push(currentUser._id);
    }

    const conversationId = await ctx.db.insert("conversations", {
      name: args.name,
      members: allMemberIds,
      isGroup: true,
    });

    return conversationId;
  },
});
export const getMembers = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) return [];

    const memberDetails = await Promise.all(
      conversation.members.map(async (memberId) => {
        return await ctx.db.get(memberId);
      })
    );

    return memberDetails.filter((m) => m !== null);
  },
});

export const addMembers = mutation({
  args: {
    conversationId: v.id("conversations"),
    memberIds: v.array(v.id("users")),
    senderId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) throw new Error("Conversation not found");

    const newMembers = [...conversation.members];
    const addedUserNames: string[] = [];

    for (const id of args.memberIds) {
      if (!newMembers.map(m => m.toString()).includes(id.toString())) {
        newMembers.push(id);
        const user = await ctx.db.get(id);
        if (user) addedUserNames.push(user.name);
      }
    }

    if (addedUserNames.length === 0) return;

    await ctx.db.patch(args.conversationId, {
      members: newMembers,
    });

    const sender = await ctx.db.get(args.senderId);
    if (!sender) return;

    const announcement = `${sender.name} added ${addedUserNames.join(", ")} to the group.`;

    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      sender: args.senderId,
      content: announcement,
      isSystem: true,
      deleted: false,
      createdAt: Date.now(),
    });

    await ctx.db.patch(args.conversationId, {
      lastMessage: announcement,
      lastMessageAt: Date.now(),
      lastMessageSender: args.senderId,
    });
  },
});

export const updateGroupDescription = mutation({
  args: {
    conversationId: v.id("conversations"),
    description: v.string(),
    senderId: v.id("users"),
  },
  handler: async (ctx, args) => {
    // 1. Update the description
    await ctx.db.patch(args.conversationId, {
      description: args.description,
    });

    // 2. Fetch sender name for the announcement
    const sender = await ctx.db.get(args.senderId);
    if (!sender) return;

    const announcement = `${sender.name} changed the group description.`;

    // 3. Insert system message
    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      sender: args.senderId,
      content: announcement,
      isSystem: true,
      deleted: false,
      createdAt: Date.now(),
    });

    // 4. Update last message in conversation
    await ctx.db.patch(args.conversationId, {
      lastMessage: announcement,
      lastMessageAt: Date.now(),
      lastMessageSender: args.senderId,
    });
  },
});

export const updateGroupName = mutation({
  args: {
    conversationId: v.id("conversations"),
    name: v.string(),
    senderId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const sender = await ctx.db.get(args.senderId);
    if (!sender) return;

    await ctx.db.patch(args.conversationId, {
      name: args.name,
    });

    const announcement = `${sender.name} changed group name to "${args.name}".`;

    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      sender: args.senderId,
      content: announcement,
      isSystem: true,
      deleted: false,
      createdAt: Date.now(),
    });

    await ctx.db.patch(args.conversationId, {
      lastMessage: announcement,
      lastMessageAt: Date.now(),
      lastMessageSender: args.senderId,
    });
  },
});

