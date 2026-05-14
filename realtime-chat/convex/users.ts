import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// Get all users of the platform (except current user) for finding friends
export const getAllUsersExceptCurrent = query({
  args: { currentUserClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.currentUserClerkId;
    
    // Get ALL users from database
    const allUsers = await ctx.db.query("users").collect();

    if (!currentClerkId) return allUsers;

    // Try to get current user from database
    let currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) return allUsers;

    // Filter out current user
    const otherUsers = allUsers.filter(
      (user) => user._id.toString() !== currentUser!._id.toString()
    );

    return otherUsers;
  },
});

export const createOrUpdateUser = mutation({
  args: {
    clerkId: v.string(),
    name: v.string(),
    image: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name,
        image: args.image,
        online: true,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: args.clerkId,
      name: args.name,
      image: args.image,
      online: true, // mark online immediately on first sign-in
    });
  },
});

// Get or create a user by clerkId - creates user if they don't exist
export const getOrCreateUser = mutation({
  args: {
    clerkId: v.string(),
    name: v.string(),
    image: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (existing) {
      return existing._id;
    }

    // Create new user
    return await ctx.db.insert("users", {
      clerkId: args.clerkId,
      name: args.name,
      image: args.image,
      online: false,
    });
  },
});

export const setUserOnline = mutation({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    
    if (user) {
      await ctx.db.patch(user._id, { online: true });
    }
  },
});

export const setUserOffline = mutation({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    
    if (user) {
      await ctx.db.patch(user._id, { online: false });
    }
  },
});

export const getUserByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();
  },
});

export const getUsers = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject;

    const users = await ctx.db.query("users").collect();

    if (!currentClerkId) return users;

    // Filter out the current user by _id when doc is found, or by clerkId string as fallback
    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (currentUser) {
      return users.filter((u) => u._id.toString() !== currentUser._id.toString());
    }

    // Doc not created yet — filter by raw clerkId
    return users.filter((u) => u.clerkId !== currentClerkId);
  },
});

export const searchUsers = query({
  args: { searchQuery: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const clerkId = identity?.subject;
    
    let currentUser = null;
    if (clerkId) {
      currentUser = await ctx.db
        .query("users")
        .withIndex("by_clerk", (q) => q.eq("clerkId", clerkId))
        .unique();
    }

    const users = await ctx.db.query("users").collect();
    
    const searchTerm = args.searchQuery;
    const filteredUsers = users.filter((u) => {
      if (currentUser && u._id.toString() === currentUser._id.toString()) return false;
      if (searchTerm && searchTerm.length > 0) {
        return u.name.toLowerCase().includes(searchTerm.toLowerCase());
      }
      return true;
    });
    
    return filteredUsers;
  },
});

export const updateProfile = mutation({
  args: {
    clerkId: v.string(),
    name: v.optional(v.string()),
    about: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (!user) throw new Error("User not found");

    const patch: any = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.about !== undefined) patch.about = args.about;
    if (args.phoneNumber !== undefined) patch.phoneNumber = args.phoneNumber;
    if (args.email !== undefined) patch.email = args.email;

    await ctx.db.patch(user._id, patch);
    return { success: true };
  },
});

export const generateUploadUrl = mutation(async (ctx) => {
  return await ctx.storage.generateUploadUrl();
});

export const updateProfileImage = mutation({
  args: {
    clerkId: v.string(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (!user) throw new Error("User not found");

    const imageUrl = await ctx.storage.getUrl(args.storageId);
    if (!imageUrl) throw new Error("Failed to get image URL");

    await ctx.db.patch(user._id, { image: imageUrl });
    return { imageUrl };
  },
});
