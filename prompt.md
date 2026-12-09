# PROJECT: REAL-TIME MULTIPLAYER LIVE WHITEBOARD

Act as a senior full-stack software engineer, UI/UX designer, and real-time systems architect.

Build a complete, production-oriented, real-time multiplayer whiteboard web application. Multiple users should be able to join the same online room and draw, paint, write, chat, share stickers/GIFs, and communicate using live voice chat.

The application should feel like a combination of Miro, Excalidraw, and Discord, with a modern multiplayer gaming experience.

IMPORTANT:
- Build a fully functional application, not just a static UI.
- All buttons and tools must work.
- Implement real-time synchronization between multiple connected users.
- Use a clean, modular, maintainable architecture.
- Do not use fake player counts, simulated chat, or hardcoded online users.
- Do not leave core features as TODO placeholders.
- Test functionality in multiple browser sessions.

# 1. TECHNOLOGY STACK

Frontend:
- Next.js with App Router
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide React icons
- Zustand for local application state

Whiteboard:
- Konva.js
- React-Konva
- HTML5 Canvas

Real-time collaboration:
- Yjs CRDT
- Hocuspocus WebSocket server (or compatible Yjs WebSocket provider)
- Yjs Awareness for live cursors and presence
- IndexedDB for optional local/offline caching

Backend:
- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Storage
- Row Level Security

Voice:
- LiveKit
- WebRTC
- LiveKit React SDK

Chat:
- WebSocket-based real-time messaging or Supabase Realtime

Media:
- GIPHY or Tenor API for GIF search
- Custom sticker library
- Supabase Storage or Cloudinary for uploaded images

Deployment:
- Vercel for the Next.js application
- A persistent hosting service for the Hocuspocus WebSocket server
- LiveKit Cloud or self-hosted LiveKit
- Supabase for database and authentication

# 2. APPLICATION BRANDING AND DESIGN

Create a unique and attractive brand for this platform.

Working project name: DRAWSPACE.

Design style:
- Modern multiplayer gaming aesthetic.
- Premium dark theme.
- Background: deep navy/charcoal.
- Accent colors: electric purple, blue and cyan.
- Smooth transitions and subtle animations.
- Rounded cards and modern glass-style panels.
- Clean typography.
- Responsive desktop, tablet and mobile layouts.

The website must look professional and polished.

Use a consistent design system for:
- Buttons
- Tooltips
- Modals
- Dropdowns
- Sidebars
- Avatars
- Notifications
- Input fields
- Player indicators

# 3. LANDING PAGE

Create a professional homepage containing:

- DRAWSPACE logo.
- Navigation bar.
- Hero section with an animated collaborative whiteboard preview.
- Main heading: "Create Together. Draw Together. Have Fun."
- Description explaining multiplayer collaboration.
- Create Room button.
- Join Room button.
- Features section.
- How It Works section.
- Footer.

The landing page should include attractive illustrations or visual previews of multiple users drawing together.

# 4. USER AUTHENTICATION

Support:

- Guest login with a custom username.
- Email/password registration.
- Login and logout.
- Optional Google authentication.
- User avatar and display name.
- Unique user ID.

Guest users should be able to enter a room without completing registration.

Validate usernames and prevent impersonation of existing authenticated users.

# 5. ROOM MANAGEMENT SYSTEM

Users should be able to:

- Create a new whiteboard room.
- Join an existing room using a room ID.
- Join using an invitation URL.
- Create public and private rooms.
- Set a room name.
- Set a room description.
- Set a maximum participant limit.
- Generate unique room IDs.
- Copy invitation links.
- Leave rooms.
- Rejoin rooms.
- Automatically save board data.

Room permissions:
- Owner
- Moderator
- Member

Room owner should be able to:
- Kick participants.
- Ban participants.
- Promote moderators.
- Lock the board.
- Clear the board.
- Change room settings.

# 6. MAIN WHITEBOARD INTERFACE

This is the most important part of the application.

Create an infinite whiteboard canvas that supports multiple simultaneous users.

Layout:

TOP BAR:
- Application logo.
- Room name.
- Room ID.
- Copy invitation link.
- Online player avatars.
- Live participant count.
- Settings menu.
- Leave room button.

LEFT TOOLBAR:
- Select tool.
- Pencil.
- Brush.
- Eraser.
- Line.
- Arrow.
- Rectangle.
- Circle.
- Triangle.
- Text.
- Fill tool.
- Image upload.
- Sticker tool.
- Hand/pan tool.

CENTER:
- Large infinite canvas.
- Smooth zooming.
- Panning.
- Grid background option.
- Whiteboard background color option.

BOTTOM BAR:
- Undo.
- Redo.
- Zoom percentage.
- Zoom in.
- Zoom out.
- Fit to screen.
- Export board.
- Save status.

RIGHT SIDEBAR:
- Chat.
- Stickers.
- GIFs.
- Players list.

Make the right sidebar collapsible.

# 7. DRAWING FEATURES

Implement all drawing tools using React-Konva and Konva.

PENCIL:
- Freehand drawing.
- Smooth strokes.
- Adjustable stroke width.
- Adjustable color.
- Rounded stroke ends.

BRUSH:
- Adjustable thickness.
- Different brush sizes.
- Opacity control.

ERASER:
- Erase individual vector objects or stroke segments.
- Support undo and redo.

SHAPES:
- Rectangle.
- Rounded rectangle.
- Circle.
- Ellipse.
- Triangle.
- Straight line.
- Arrow.
- Custom polygon.

TEXT:
- Add text anywhere on the canvas.
- Edit existing text.
- Change font size.
- Change font family.
- Bold and italic.
- Text alignment.
- Text color.

FILL:
- Change the fill color of shapes.
- Support transparent fills.
- Support gradient fills where practical.
- If implementing a pixel bucket tool, isolate it to an appropriate raster layer.

OBJECT CONTROLS:
- Select objects.
- Move objects.
- Resize objects.
- Rotate objects.
- Duplicate objects.
- Delete objects.
- Bring forward.
- Send backward.
- Group and ungroup objects where practical.

COLOR PICKER:
- Color palette.
- Custom HEX color input.
- Recently used colors.
- Stroke color.
- Fill color.

# 8. REAL-TIME MULTIPLAYER COLLABORATION

Use Yjs with Hocuspocus for collaborative document synchronization.

Every user connected to the same room must see the same whiteboard.

Requirements:

- Synchronize drawings.
- Synchronize shapes.
- Synchronize text.
- Synchronize object movements.
- Synchronize object deletion.
- Synchronize color and size changes.
- Synchronize undoable document operations.
- Support simultaneous editing by multiple users.
- Handle reconnecting users.
- Recover the latest board state after refreshing.

Use Yjs shared data structures to maintain the board's collaborative state.

Important performance requirements:

- Do not send a separate database write for every pointer movement.
- Batch and throttle drawing updates.
- Send lightweight temporary drawing previews when needed.
- Persist completed drawing operations.
- Avoid unnecessary React re-renders.
- Handle concurrent updates correctly.
- Ensure object IDs are unique.

Use Yjs Awareness for temporary information such as:
- User cursor position.
- Current drawing color.
- Current selected tool.
- Active user status.
- User display name and avatar.

Cursor movement should be visible to other players without excessive network traffic.

# 9. LIVE PLAYER CURSORS

Every player should have an individual cursor.

Requirements:
- Show cursor position in real time.
- Display username beside the cursor.
- Use different cursor colors.
- Display a pointer or pencil indicator depending on the active tool.
- Show live drawing previews when practical.
- Smooth cursor movement.
- Hide stale cursors when a player disconnects.

Do not persist cursor movements as permanent whiteboard objects.

# 10. TEXT CHAT

Build a fully functional real-time chat panel.

Features:
- Send text messages.
- Receive messages instantly.
- Display sender name.
- Display sender avatar.
- Message timestamps.
- Emoji support.
- Emoji reactions.
- Auto-scroll to latest message.
- Enter to send.
- Shift + Enter for a new line.
- Basic message moderation.

Chat should work independently of the whiteboard synchronization system.

# 11. STICKERS AND GIFS

Create a dedicated media panel with two tabs:

STICKERS:
- Built-in sticker collection.
- Emoji stickers.
- Fun illustrations.
- Drag stickers onto the whiteboard.
- Resize and rotate stickers.
- Stickers should synchronize across all players.

GIFS:
- Integrate GIPHY or Tenor search API.
- Search GIFs by keyword.
- Display GIF previews.
- Insert GIFs into the chat.
- Optionally place GIFs on the whiteboard.
- Synchronize inserted media with other players.

Use API keys only on the server. Do not expose secret keys in frontend code.

# 12. LIVE VOICE CHAT

Use LiveKit and WebRTC.

Requirements:
- Join voice chat.
- Leave voice chat.
- Mute microphone.
- Unmute microphone.
- Show microphone status.
- Show active speakers.
- Show speaking animation.
- Show participant names.
- Individual volume controls.
- Handle microphone permission errors.
- Handle temporary connection failures.
- Reconnect automatically when possible.

Create a floating voice control panel.

Generate LiveKit access tokens through a secure server-side endpoint.

Never expose LiveKit API secrets to the browser.

Voice chat must be real audio communication between users, not a simulated interface.

# 13. PLAYER LIST

Create a player panel containing:

- Avatar.
- Username.
- Online status.
- Microphone status.
- Speaking indicator.
- Moderator badge.
- Owner badge.

Show the number of connected players.

Update the player list immediately when somebody joins or leaves.

# 14. DATABASE DESIGN

Use Supabase PostgreSQL.

Create suitable tables:

profiles:
- id
- username
- avatar_url
- created_at

rooms:
- id
- room_code
- room_name
- owner_id
- is_public
- max_players
- created_at
- updated_at

room_members:
- id
- room_id
- user_id
- role
- joined_at
- last_seen

board_snapshots:
- id
- room_id
- document_state
- version
- created_at

chat_messages:
- id
- room_id
- sender_id
- message_type
- content
- media_url
- created_at

room_bans:
- id
- room_id
- user_id
- banned_by
- created_at

Add appropriate indexes, foreign keys and Row Level Security policies.

Store board snapshots and collaborative document updates efficiently.

Do not store high-frequency cursor updates in PostgreSQL.

Implement automatic persistence and periodic snapshots.

# 15. SECURITY

Implement:

- Secure authentication.
- Room access verification.
- Server-side permission validation.
- Supabase Row Level Security.
- Secure LiveKit token generation.
- WebSocket authentication.
- Input validation using Zod.
- Rate limiting.
- Chat spam prevention.
- Upload size and file-type validation.
- Protection against unauthorized room access.

Guest access must be restricted to the permissions granted by the room.

# 16. PERFORMANCE AND RELIABILITY

The application should be optimized for multiple simultaneous users.

Requirements:

- Efficient canvas rendering.
- Separate static and interactive canvas layers.
- Throttled cursor updates.
- Batched drawing synchronization.
- Lazy loading of GIFs and stickers.
- Efficient board serialization.
- Automatic reconnection.
- Connection status indicators.
- Handle slow internet connections.
- Prevent duplicate messages and drawing operations.
- Avoid memory leaks.
- Support large boards through appropriate rendering and persistence optimizations.

Use server-side scaling strategies for WebSocket connections and shared room state when the number of rooms and users grows.

# 17. RESPONSIVE DESIGN

Desktop:
- Full whiteboard workspace.
- Left toolbar.
- Right chat and player panel.
- Top navigation.

Tablet:
- Compact toolbar.
- Collapsible chat.
- Touch support.

Mobile:
- Responsive whiteboard.
- Touch drawing.
- Pinch-to-zoom.
- Compact floating toolbar.
- Collapsible chat.
- Voice controls.

# 18. EXPORT AND SAVE

Implement:

- Automatic board saving.
- Export as PNG.
- Export as SVG where supported.
- Export as PDF.
- Restore previous board state.
- Clear board with confirmation.
- Board background customization.

Make sure exported boards contain the actual canvas content, not just a screenshot of the application interface.

# 19. ERROR HANDLING

Create proper error states for:

- Internet disconnection.
- Failed room connection.
- Invalid room ID.
- Room full.
- Unauthorized access.
- Microphone permission denied.
- Failed media upload.
- GIF API failure.
- Database errors.

Show friendly notifications and retry options.

# 20. TESTING

Test the application using at least two separate browser sessions.

Verify:

1. Player A creates a room.
2. Player B joins using the room code.
3. Both players see each other's cursors.
4. Player A draws a line.
5. Player B sees the line immediately.
6. Player B creates a shape.
7. Player A sees the shape.
8. Both players can draw simultaneously.
9. Both players can undo their own operations without incorrectly undoing the other player's work.
10. Both players can send and receive messages.
11. Both players can insert stickers and GIFs.
12. Both players can join the same voice room and hear each other.
13. Refreshing the browser restores the saved board.
14. Leaving and rejoining a room works correctly.
15. Unauthorized users cannot access private rooms.

Fix any errors discovered during testing.

# 21. DEVELOPMENT APPROACH

Work in phases.

PHASE 1:
- Set up the Next.js project.
- Create the design system.
- Build the landing page.
- Build authentication.
- Build room creation and joining.

PHASE 2:
- Implement the whiteboard.
- Implement drawing tools.
- Implement shapes, text, colors and object selection.
- Implement zoom and pan.
- Implement undo and redo.

PHASE 3:
- Set up Yjs and Hocuspocus.
- Implement collaborative synchronization.
- Implement live cursors.
- Implement participant presence.
- Test multiple browser sessions.

PHASE 4:
- Implement real-time text chat.
- Implement stickers.
- Implement GIF search and insertion.
- Implement player list.

PHASE 5:
- Integrate LiveKit voice chat.
- Implement microphone controls.
- Implement speaking indicators.

PHASE 6:
- Implement persistence.
- Implement export.
- Implement moderation and security.
- Optimize performance.

PHASE 7:
- Run complete tests.
- Fix all errors.
- Verify real-time synchronization.
- Prepare production deployment documentation.

# 22. IMPORTANT DEVELOPMENT INSTRUCTIONS

Before coding:

1. Analyze the complete project requirements.
2. Create a detailed implementation plan.
3. Design the project folder structure.
4. Identify all required packages and services.
5. Identify environment variables.
6. Create the database schema and security policies.

During development:

- Build reusable components.
- Use strict TypeScript.
- Follow clean coding practices.
- Separate frontend, backend and collaboration logic.
- Never hardcode API secrets.
- Do not create fake real-time functionality.
- Do not skip core functionality.
- Run the application and fix compilation errors.
- Test features in the browser.

If a third-party service requires API credentials, implement the real integration and provide clear setup instructions. Never pretend that an integration works without credentials.

If a feature is too large to implement in one phase, finish and test the current phase before moving forward.

# FINAL OBJECTIVE

Deliver a fully functional multiplayer web-based whiteboard where multiple people can:

- Join the same room.
- Draw and paint together.
- Write text and create shapes.
- Fill colors and erase drawings.
- See live player cursors.
- Chat with each other.
- Share stickers and GIFs.
- Talk through live voice chat.
- Save and restore their whiteboard.

The final product should be visually impressive, responsive, stable, secure and ready for real-world deployment.

Do not stop after generating the homepage. Continue implementing the complete application according to the phases above.