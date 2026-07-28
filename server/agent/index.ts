import { generateText, CoreMessage } from 'ai';
import { google } from '@ai-sdk/google';
import { Expense } from './types';
import { financeTools, executeTool } from '../tools';

export class FinanceAgent {
  private expenses: Expense[];
  private messages: CoreMessage[] = [];

  constructor(expenses: Expense[]) {
    this.expenses = expenses;
  }

  async run(query: string): Promise<string> {
    this.messages.push({ role: 'user', content: query });

    let iterations = 0;
    const maxIterations = 6;

    while (iterations < maxIterations) {
      iterations++;
      try {
        const result = await generateText({
          model: google('gemini-2.5-flash'),
          system: `You are a personal finance assistant.
Today is December 30, 2025. All relative dates (e.g. "this month", "last month", "the month before", "September") must be interpreted relative to December 30, 2025.
- "this month" is December 2025 (2025-12-01 to 2025-12-31)
- "last month" is November 2025 (2025-11-01 to 2025-11-30)
- "the month before" is October 2025 (2025-10-01 to 2025-10-31)
- "September" refers to September 2025 (unless context specifies 2024 or another year)

Rules:
1. All numerical answers and calculations must be based strictly on tool results. Do not guess or do manual math.
2. If the user asks for averages, totals, medians, or breakdowns, call the appropriate statistics or aggregation tools instead of listing all expenses and calculating them yourself.
3. Preserve the context of earlier messages in the conversation (e.g., if the user asks a follow-up like "What about the month before?", remember the category/filters from the previous question).
4. Return concise, readable answers. Format money consistently as $XX.XX.
5. Clearly state if no matching expenses are found.
6. When listing individual expenses, format them as a readable list or table with Date, Category, Vendor, and Amount.`,
          messages: this.messages,
          tools: financeTools
        });

        // Check if the model made tool calls
        if (result.toolCalls && result.toolCalls.length > 0) {
          // Construct the assistant message content containing both text and tool calls
          const assistantContent: any[] = [];
          if (result.text) {
            assistantContent.push({ type: 'text', text: result.text });
          }
          
          for (const tc of result.toolCalls) {
            assistantContent.push({
              type: 'tool-call',
              toolCallId: tc.toolCallId,
              toolName: tc.toolName,
              args: (tc as any).args || (tc as any).input
            });
          }

          // Push the assistant message with tool calls to memory
          this.messages.push({
            role: 'assistant',
            content: assistantContent
          } as any);

          const toolResults: any[] = [];
          for (const tc of result.toolCalls) {
            const args = (tc as any).args || (tc as any).input;
            try {
              const toolResult = executeTool(tc.toolName, args, this.expenses);
              toolResults.push({
                type: 'tool-result',
                toolCallId: tc.toolCallId,
                toolName: tc.toolName,
                result: toolResult,
                output: {
                  type: 'json',
                  value: toolResult
                }
              });
            } catch (err: any) {
              const errorResult = { error: err.message || 'Execution error' };
              toolResults.push({
                type: 'tool-result',
                toolCallId: tc.toolCallId,
                toolName: tc.toolName,
                result: errorResult,
                output: {
                  type: 'json',
                  value: errorResult
                }
              });
            }
          }

          // Push the tool results to memory
          this.messages.push({
            role: 'tool',
            content: toolResults
          } as any);

          // Continue the loop to let the model generate the final response
          continue;
        }

        // If no tool calls, this is the final text response
        this.messages.push({
          role: 'assistant',
          content: result.text
        });

        return result.text;
      } catch (error: any) {
        console.error('Error in agent run:', error);
        return `Sorry, I encountered an error: ${error.message || error}`;
      }
    }

    return 'Sorry, I reached the maximum number of tool execution steps without producing a final answer.';
  }
}
