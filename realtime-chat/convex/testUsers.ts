import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const createTestUsers = mutation({
  args: {},
  handler: async (ctx) => {
    const testUsers = [
      {
        clerkId: "test1@example.com",
        name: "Test User 1",
        image: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop",
        online: true,
      },
      {
        clerkId: "test2@example.com", 
        name: "Test User 2",
        image: "https://images.unsplash.com/photo-1494790108755-2616b612b786?w=150&h=150&fit=crop",
        online: false,
      },
      {
        clerkId: "test3@example.com",
        name: "Test User 3", 
        image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop",
        online: true,
      },
    ];

    const createdIds = [];
    for (const testUser of testUsers) {
      const existing = await ctx.db
        .query("users")
        .withIndex("by_clerk", (q) => q.eq("clerkId", testUser.clerkId))
        .unique();
      
      if (!existing) {
        const id = await ctx.db.insert("users", testUser);
        createdIds.push(id);
      }
    }

    return { success: true, createdCount: createdIds.length };
  },
});
export const deleteTestUsers = mutation({
  args: {},
  handler: async (ctx) => {
    const testClerkIds = [
      "test1@example.com",
      "test2@example.com",
      "test3@example.com",
    ];

    let deletedCount = 0;
    
    // Delete by specific clerkId
    for (const clerkId of testClerkIds) {
      const existing = await ctx.db
        .query("users")
        .withIndex("by_clerk", (q) => q.eq("clerkId", clerkId))
        .unique();
      
      if (existing) {
        await ctx.db.delete(existing._id);
        deletedCount++;
      }
    }

    // Also delete any users with "Test User" in their name as a safety net
    const allUsers = await ctx.db.query("users").collect();
    for (const user of allUsers) {
      if (user.name.toLowerCase().includes("test user")) {
        await ctx.db.delete(user._id);
        deletedCount++;
      }
    }

    return { success: true, deletedCount };
  },
});
