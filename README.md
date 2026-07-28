# Personal Finance Agent

A conversational AI assistant for exploring personal expense data in natural language. The agent can calculate spending totals, averages, medians, category breakdowns, and anomalies while remembering the context of follow-up questions.

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/ChenAsraf64/personal-finance-agent.git
cd personal-finance-agent
```

### 2. Install the dependencies

This project uses npm workspaces, so the root command installs the dependencies for the frontend and backend.

```bash
npm install
```

### 3. Add your Gemini API key

Create an environment file inside the `server` folder:

```bash
cd server
touch .env
```

Open `server/.env` in your editor and add:

```env
GOOGLE_GENERATIVE_AI_API_KEY=your_api_key_here
```

You can create a free Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey).

> The variable name must be `GOOGLE_GENERATIVE_AI_API_KEY`, because that is the name expected by the Google provider in the AI SDK. Never commit your `.env` file or share your API key.

Return to the project root:

```bash
cd ..
```

### 4. Start the application

```bash
npm run dev
```

This starts the React frontend and Express backend together with hot reloading. Open [http://localhost:5173](http://localhost:5173) in your browser.

## Example Questions

The assistant supports natural questions and contextual follow-ups such as:

```text
How much did I spend on groceries last month?
What about the month before?
Did I spend more in the latest month?
Now exclude outliers from both months.
```

It can also answer questions about:

- Spending totals by category or date range
- Average and median expenses
- Comparisons between months or categories
- Transactions above or below a chosen amount
- Unusual expenses and statistical outliers

## How It Works

The application has two npm workspaces:

- `public/` contains the React, TypeScript, Vite, and Mantine frontend.
- `server/` contains the Express API and the conversational finance agent.

The backend uses the Vercel AI SDK with Google's Gemini model. The agent selects finance tools with Zod-validated inputs to analyze the expense dataset, and it keeps conversation history so follow-up questions retain their context. Large raw datasets are kept out of the model's memory; only the relevant analysis results are returned to the agent.

## Project Structure

```text
personal-finance-agent/
├── public/                  # React frontend
│   └── src/
├── server/
│   ├── agent/               # Agent behavior and conversation flow
│   ├── controllers/         # API request handlers
│   ├── expenses_data/       # Expense dataset
│   ├── routes/              # Express routes
│   ├── services/            # Finance assistant service
│   ├── tools/               # Agent analysis tools
│   └── utils/               # CSV, date, math, and anomaly helpers
├── package.json             # Workspace scripts
└── README.md
```

## Available Commands

Run these commands from the project root:

```bash
npm run dev       # Start the frontend and backend in development mode
npm run build     # Create production builds for both workspaces
npm start         # Start the built backend
```

## Production Build

To verify and build the project:

```bash
npm run build
npm start
```

The frontend production files are generated in `public/dist`, and the compiled server files are generated in `server/dist`.

## Tech Stack

- React 19 and TypeScript
- Vite
- Mantine UI
- Node.js and Express
- Vercel AI SDK
- Google Gemini
- Zod

## Data and Privacy

The included expense data is processed locally by the backend. Relevant prompts and tool results are sent to the configured Gemini model to generate responses. Do not add real financial data unless you understand and accept the data-handling policies of the model provider.
