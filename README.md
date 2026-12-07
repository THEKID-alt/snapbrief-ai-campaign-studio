# SnapBrief AI Campaign Studio

Build a production-quality SaaS web application called SnapBrief, an AI-powered marketing campaign generator for small businesses and creators. This must be a genuinely functional full-stack MVP, not a static mockup, and should be structured for future commercial SaaS expansion.

PRODUCT FLOW:
Public landing page -> authentication -> private dashboard -> multi-step Create Campaign flow -> AI generation -> polished editable Campaign Workspace -> save/history/search/duplicate/rename/delete -> export -> settings.

AUTHENTICATION:
Implement proper sign up, login, logout, password reset, persistent sessions, protected routes, and strict per-user data isolation. Use the platform's supported secure auth/database stack. Never expose secrets client-side.

DASHBOARD:
Premium dashboard with SnapBrief branding, Create Campaign CTA, recent campaigns, status, creation date, product name, quick actions, profile/settings, search, and an attractive new-user empty state: “Turn one product into an entire marketing campaign.” with Upload your product -> Describe it -> Generate your campaign.

CAMPAIGN CREATION:
Use a polished responsive multi-step wizard with validation, progress indicator, back/next controls, autosave where sensible, loading/error/success states.
Step 1 Product information: product name, description, category, price, main benefits, key features, target audience, brand tone, main selling point, CTA, and one or more product image uploads with common formats, previews, remove/replace. Store uploads securely and associate with user/campaign.
Step 2 Objective: Product launch, Increase sales, Brand awareness, Website traffic, Social media growth, Lead generation, Other, plus custom objective.
Step 3 Audience: age range, location, interests, pain points, desired outcome.
Step 4 Style: Premium, Minimal, Bold, Playful, Luxury, Professional, Cinematic, Energetic, plus custom style description.

AI GENERATION:
Create a secure server-side AI abstraction so the provider/model can be swapped later without rewriting the app. API keys must only exist in server-side environment variables. If no AI key is configured, use clearly labeled DEMO DATA only, with UI messaging that it is demo data and not live AI generation. Never pretend demo output is live. Handle missing keys, rate limits, malformed responses, and network errors gracefully.
Generate and persist a complete campaign with:
A Strategy: campaign concept, target audience summary, core message, USP, recommended positioning, campaign angle.
B Ads: at least 3 variations, each headline, primary text, short description, CTA.
C Social: Instagram, TikTok, Facebook, LinkedIn versions appropriate to each platform.
D Email: subject, preview text, body, CTA.
E Video ad concept: duration, hook, scene-by-scene storyboard, visual description, camera direction, on-screen text, voiceover, music/sound direction, final CTA, usable as an AI-video brief.
F Landing page: hero headline/subheading/CTA, problem, benefits, features, clearly marked social-proof placeholder, FAQ, final CTA.

CAMPAIGN WORKSPACE:
Polished workspace with Overview, Strategy, Ads, Social, Email, Video, Landing Page tabs/sections. Every generated section editable. Users can edit, regenerate only that section, copy, save, reset, and export. Regeneration must use the saved campaign context and update only the selected section. Include realistic loading, success, error, empty, and confirmation states.

HISTORY:
Persist campaigns. Dashboard supports open, rename, duplicate, delete with confirmation, search, status and timestamps. Strict user ownership on all queries/mutations.

DATABASE:
Use a proper PostgreSQL/Supabase-style schema for user profile/brand settings, campaigns, campaign sections/content, product information, campaign settings, and secure image metadata/storage references. Include created_at and updated_at timestamps and row-level security/user isolation. Avoid duplicating auth user records unnecessarily. Add indexes useful for per-user history/search.

EXPORT:
Copy to clipboard, download structured campaign document, download individual sections. Keep export service modular so PDF can be added later. Use a real downloadable structured format such as Markdown or HTML/TXT rather than a fake button.

SETTINGS:
Profile information, brand information, default brand tone, default target audience, account settings. Persist defaults and prefill new campaign forms where appropriate.

COMMERCIAL ARCHITECTURE:
Prepare clean domain/service abstractions for future free/pro plans, usage limits, AI credits, subscriptions, team accounts, brand kits, analytics, additional models, API access. Do not implement fake payments. Include a sensible plan/usage model only if it helps architecture, with no fake billing claims. Real payment integration can be added later.

DESIGN:
Premium modern startup SaaS. Clean typography, strong spacing, rounded cards, subtle borders, restrained elegant animation, excellent responsive desktop/tablet/mobile layouts, clear hierarchy. Avoid excessive gradients, generic “AI” visual clichés, huge text, clutter, excessive animation, and stock-photo-heavy sections. Create a distinctive SnapBrief identity with polished icons and microinteractions.

LANDING PAGE:
Public page before auth. Hero headline: “Turn one product into an entire marketing campaign.” Supporting copy: “SnapBrief transforms your product information into ads, social content, email campaigns, landing-page copy, and video concepts in minutes.” Primary CTA “Create Your First Campaign”, secondary “See How It Works”. Sections for How SnapBrief works, Features, Example campaign, Why SnapBrief, FAQ, Final CTA. No fake testimonials or fake company logos. Any social proof should be explicitly marked as a placeholder.

CODE QUALITY:
Use modular reusable components, strong TypeScript types, schema validation, secure server-side operations, proper error handling, protected routes, accessible controls, responsive layouts, and maintainable service boundaries. Do not hardcode credentials. Add useful comments only. Test the major user flow and fix obvious runtime/build errors before considering it complete.

IMPORTANT IMPLEMENTATION DETAIL:
Please actually implement the backend/database/auth/storage and functional flows rather than only designing screens. Provision/use the supported cloud database and storage/auth facilities. If an external AI provider is unavailable, make the application fully testable with clearly labeled demo generation data while preserving the production server-side AI abstraction.

FINAL RESPONSE IN THE PROJECT:
Summarize what was built, what is fully functional, external API keys/services required, and what remains before commercial launch.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/def492b4-46c5-4b7d-9edb-545930ca9308).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
