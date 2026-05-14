import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

// This API route fetches all users from Clerk directly
export async function GET() {
  try {
    // Protect the route - require authentication
    const { userId } = await auth();
    
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get the list of all users from Clerk using their API
    // We'll use the Clerk JavaScript SDK which is already installed
    const clerkResponse = await fetch(`https://api.clerk.com/v1/users?limit=100`, {
      headers: {
        // Use the CLERK_SECRET_KEY from environment
        Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
      },
    });

    if (!clerkResponse.ok) {
      const error = await clerkResponse.text();
      console.error("Clerk API error:", error);
      return NextResponse.json({ error: "Failed to fetch users from Clerk" }, { status: 500 });
    }

    const clerkUsers = await clerkResponse.json();

    // Transform Clerk users to our format
    const users = clerkUsers.map((user: any) => ({
      clerkId: user.id,
      name: user.full_name || user.first_name || "User",
      image: user.image_url,
      online: false, // We can't get online status from Clerk directly
    }));

    return NextResponse.json(users);
  } catch (error) {
    console.error("Error fetching Clerk users:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

