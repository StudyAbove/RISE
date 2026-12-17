<p align="center">
  <img src="assets/rise-header.png" alt="A watercolor sun rising over green hills" width="100%" />
</p>

<h1 align="center">RISE</h1>

<p align="center">
  <strong>Study · Balance · Grow</strong><br />
  A calmer way for college students to plan schoolwork around real life.
</p>

<p align="center">
  Senior Capstone Project · California State University, Long Beach · 2026
</p>

---

## Why we built RISE

As upperclassmen, we've all felt it: three classes, a job, a family birthday, and an assignment you forgot about until the night before. Canvas shows deadlines but not how much work they are. Your calendar shows your life but not your schoolwork. Nothing puts the two together, so stress builds up and procrastination wins.

**RISE brings your Canvas classes and your personal calendar into one place.** It estimates how long each assignment really takes, breaks big work into small steps, and plans your week around the time you actually have. When things get overwhelming, it helps you take a breath and take the next small step.

## What RISE does

### 🌅 Home: your week at a glance
- **Weekly forecast** shows whether you have a light, medium or heavy week, which day is busiest and why (like "Thursday: Work and Dentist"), and the big plans coming up.
- **High Priority Tasks** shows what's due soon and what to start early so you get ahead.
- **Mood check-in** lets you rate how you feel in a few taps, right next to the forecast.
- **Streaks** reward you for finishing work on time, day after day.

### 📚 Canvas, connected
- The **RISE Canvas Sync** Chrome extension brings your courses, assignments and syllabi into the app. You connect it once with a 6-digit code from the app.
- **AI reads each assignment and syllabus** to estimate how long the work will take and to find details like professor contact info and office hours.

### 🧩 Assignments, broken down
- Every assignment gets **microtasks**: small, realistic steps with time estimates, so starting feels easy.
- The **List** tab lets you filter by class, swipe to complete, and undo if you swipe by accident.

### 📅 Calendar and study plan
- Connect **Apple** or **Google Calendar**. RISE plans study time around your classes, work and personal events, so nothing gets double-booked.
- **Focus sessions** and **guided breaks** help you work in healthy chunks.

### 🆘 Help when you're stuck
One tap on **Help** gives you three ways forward:
- **Breathing:** a short guided breathing exercise to reset.
- **Ask for an extension:** RISE drafts a respectful email to your professor and can send it as a Canvas message.
- **Office hours:** see your professor's office hours next to your own calendar and pick a time that works.

### 📈 Analytics
See how your mood, breaks and study time change over the weeks, so you can spot what helps you do your best.

## Built with

| Area | Tools |
| --- | --- |
| **Mobile app** | React Native, Expo, TypeScript, React Navigation |
| **Backend** | Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions) |
| **AI** | Claude by Anthropic, for time estimates, microtasks, syllabus reading and extension emails |
| **Integrations** | Canvas (Chrome extension), Apple Calendar, Google Calendar |
| **Design** | Figma |
| **Testing** | Jest, React Native Testing Library |

## Getting started

### Prerequisites

- Node.js 20.19.4 or newer (required by Expo SDK 57)
- npm and Git
- Xcode and the iOS Simulator (macOS), or an Android emulator

### Install and run

```bash
git clone https://github.com/StudyAbove/RISE.git
cd RISE
npm install
cp .env.example .env
```

Add the Supabase values to `.env` (ask a team member for the shared development values, and never commit `.env`):

```env
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Then start the app:

```bash
npx expo start        # then press i for the iOS Simulator
```

Signing in uses a magic link sent to your email. To open the link in the iOS Simulator, run `xcrun simctl openurl booted "<the link from the email>"`.

### Skip login during development

To try screens without signing in, add `EXPO_PUBLIC_DEV_SKIP_AUTH=true` to `.env` and restart with `npx expo start -c`. The app opens on Home with sample calendar events. This only works in development builds; remove the line to test the real login. The switch lives in `src/lib/devFlags.ts`.

### Run the Canvas extension

The extension in `extension/` is plain JavaScript loaded straight into Chrome, with no build step.

1. Copy `extension/config.example.js` to `extension/config.js` and set `supabaseUrl` to your `EXPO_PUBLIC_SUPABASE_URL`.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the `extension/` folder.
3. Open Canvas. RISE pop-ups walk you through connecting with your school email and the 6-digit code from the app.

The extension syncs each time you open Canvas (at most every 30 minutes), or right away with **Sync now**. After changing extension files, reload it in `chrome://extensions` and refresh Canvas. Its install guide is published at [studyabove.github.io/RISE](https://studyabove.github.io/RISE/).

### Set up the AI features

The Edge Functions in `supabase/functions/` use Claude. Set up once per Supabase project:

1. Create an API key at [platform.claude.com](https://platform.claude.com).
2. Save it as a Supabase secret, never in `.env` or git: `npx supabase secrets set ANTHROPIC_API_KEY=<your key>`
3. Deploy the functions, for example `npx supabase functions deploy estimate-assignments`.

Until AI estimates arrive, or if a student turns AI off in Settings, RISE uses its own estimates based on each assignment's title and instructions.

### Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run ios` | Run on the iOS Simulator |
| `npm run android` | Run on an Android emulator or device |
| `npm test` | Run the test suite |
| `npx tsc --noEmit` | Type-check the project |

## Project structure

```text
RISE/
├── assets/            # Images, icons and illustrations
├── extension/         # RISE Canvas Sync Chrome extension
├── extension-site/    # Install guide for the extension (GitHub Pages)
├── jest/              # Test setup and mocks
├── supabase/
│   ├── functions/     # Edge Functions (Canvas sync, AI estimates, microtasks, emails)
│   └── migrations/    # Database schema and security rules
└── src/
    ├── components/    # Shared UI components
    ├── features/      # One folder per feature: home, assignments, calendar,
    │                  # canvas, help, mood, analytics, onboarding, settings, …
    ├── hooks/         # Shared React hooks
    ├── lib/           # Supabase client and app configuration
    ├── models/        # Shared TypeScript models
    ├── repositories/  # Data access
    ├── services/      # Shared services
    └── theme/         # Colors, fonts and text styles
```

## The team

Everyone on the team designed and built features for RISE. Each of us also took on a role:

| Name | Role | Profile |
| --- | --- | --- |
| Mo Gibson | Team Lead and Project Manager · Developer | [LinkedIn](https://www.linkedin.com/in/mo-gibson-5978b7354/) |
| Julia Matinyan | Quality Control and Backlog Management · Developer | [LinkedIn](https://www.linkedin.com/in/jmatinyan) |
| Jesus Vaquero | Code Reviews and Merges · Developer | |
| Bighani Lometillo | Developer | [LinkedIn](https://www.linkedin.com/in/bighani-lometillo-259388302/) |
| Lisseth Zamora Martinez | Developer | |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: start from an up-to-date `main`, make one branch per issue (for example `feature/24-create-account`), and open a pull request into `main`.

## License

RISE is licensed under the [MIT License](LICENSE).

## Disclaimer

RISE was built as a senior capstone project at CSULB. It is a student project, not a commercial product, and is not published on the App Store or Google Play.

## Contact

Questions or ideas? Email rise@gmail.com or [open an issue](https://github.com/StudyAbove/RISE/issues).
