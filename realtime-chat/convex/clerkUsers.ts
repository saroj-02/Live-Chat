import { query } from "./_generated/server";

interface User {
  clerkId: string;
  name: string;
  image: string;
  online: boolean;
}

export const getClerkUsers = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    try {
      // Direct Clerk API call using secret key
      const response = await fetch(`https://api.clerk.com/v1/users?limit=100`, {
        headers: {
          Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        console.error('Clerk API error:', response.status, response.statusText);
        return [];
      }

      const data = await response.json();
      const clerkUsers: User[] = data.data.map((u: any) => ({
        clerkId: u.id,
        name: u.full_name || u.first_name || u.last_name || 'User',
        image: u.profile_image_url || u.image_url || '',
        online: false,
      }));

      // Filter current user
      return clerkUsers.filter(u => u.clerkId !== identity.subject);
    } catch (error) {
      console.error('Error fetching Clerk users:', error);
      return [];
    }
  },
});

