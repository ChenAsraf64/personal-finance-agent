import { z } from 'zod';
import { tool } from 'ai';
import { Expense } from '../agent/types';
import { isBetween } from '../utils/date-helpers';
import { detectAnomalies } from '../utils/anomaly-helper';
import { sum, mean, median, min, max } from '../utils/math-helpers';

// Helper to parse month names/numbers
function parseMonth(monthInput: string | number): number | null {
  if (typeof monthInput === 'number') {
    return monthInput >= 1 && monthInput <= 12 ? monthInput : null;
  }
  const clean = monthInput.toLowerCase().trim();
  if (clean === 'last month') return 11;
  if (clean === 'this month') return 12;
  if (clean === 'the month before' || clean === 'month before') return 10;

  const num = parseInt(clean, 10);
  if (!isNaN(num) && num >= 1 && num <= 12) {
    return num;
  }

  const months = [
    ['jan', 'january', '1'],
    ['feb', 'february', '2'],
    ['mar', 'march', '3'],
    ['apr', 'april', '4'],
    ['may', '5'],
    ['jun', 'june', '6'],
    ['jul', 'july', '7'],
    ['aug', 'august', '8'],
    ['sep', 'september', '9'],
    ['oct', 'october', '10'],
    ['nov', 'november', '11'],
    ['dec', 'december', '12']
  ];
  for (let i = 0; i < months.length; i++) {
    if (months[i].includes(clean)) {
      return i + 1;
    }
  }
  return null;
}

// Helper to get month boundaries
function getMonthDateRange(month: number, year: number): { startDate: string; endDate: string } {
  const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { startDate: startStr, endDate: endStr };
}

// Core filtering function
export function filterAndCleanExpenses(
  expenses: Expense[],
  filters: {
    category?: string;
    startDate?: string;
    endDate?: string;
    month?: string | number;
    year?: number;
    minAmount?: number;
    maxAmount?: number;
    excludeAnomalies?: boolean;
    anomalyThreshold?: number;
  }
): Expense[] {
  let result = expenses;

  // Resolve month and year into startDate/endDate if present
  let resolvedStartDate = filters.startDate;
  let resolvedEndDate = filters.endDate;

  if (filters.month !== undefined) {
    const monthNum = parseMonth(filters.month);
    if (monthNum !== null) {
      const yearNum = filters.year ?? 2025; // Default to 2025 since today is Dec 30, 2025
      const range = getMonthDateRange(monthNum, yearNum);
      resolvedStartDate = range.startDate;
      resolvedEndDate = range.endDate;
    }
  } else if (filters.year !== undefined) {
    // If only year is provided, filter by entire year
    resolvedStartDate = `${filters.year}-01-01`;
    resolvedEndDate = `${filters.year}-12-31`;
  }

  // 1. Filter by category (case-insensitive)
  if (filters.category) {
    const targetCat = filters.category.toLowerCase().trim();
    result = result.filter(e => e.category?.toLowerCase() === targetCat);
  }

  // 2. Filter by date range
  if (resolvedStartDate || resolvedEndDate) {
    result = result.filter(e => isBetween(e.date, resolvedStartDate, resolvedEndDate));
  }

  // 3. Filter by amount range
  if (filters.minAmount !== undefined) {
    result = result.filter(e => e.amount >= filters.minAmount!);
  }
  if (filters.maxAmount !== undefined) {
    result = result.filter(e => e.amount <= filters.maxAmount!);
  }

  // 4. Exclude anomalies / outliers
  if (filters.excludeAnomalies) {
    const thresholdMultiplier = filters.anomalyThreshold ?? 2.0;
    const anomalies = detectAnomalies(result, thresholdMultiplier);
    const anomalySet = new Set(anomalies);
    result = result.filter(e => !anomalySet.has(e));
  }

  return result;
}

// Zod schemas for tools
const commonFilters = {
  category: z.string().optional().describe('Expense category (e.g., groceries, dining, utilities, subscriptions, transportation, shopping, health, entertainment)'),
  startDate: z.string().optional().describe('Filter start date inclusive (format: YYYY-MM-DD)'),
  endDate: z.string().optional().describe('Filter end date inclusive (format: YYYY-MM-DD)'),
  month: z.union([z.string(), z.number()]).optional().describe('Filter by specific month name or number (e.g., "September", 9, "last month")'),
  year: z.number().optional().describe('Filter by specific year (defaults to 2025 if month is provided)'),
  minAmount: z.number().optional().describe('Minimum amount of the expense'),
  maxAmount: z.number().optional().describe('Maximum amount of the expense'),
  excludeAnomalies: z.boolean().optional().describe('Set to true to exclude outliers/anomalies from the calculation'),
  anomalyThreshold: z.number().optional().describe('Outlier detection sensitivity multiplier (default is 2.0)')
};

export const financeTools = {
  filter_expenses: tool({
    description: 'Retrieve a list of individual expenses matching specific filter criteria. Use this when the user asks to see/list/show specific transactions.',
    inputSchema: z.object({
      ...commonFilters,
      limit: z.number().optional().describe('Maximum number of items to return (default is 30 to prevent context bloat)')
    })
  }),

  calculate_statistics: tool({
    description: 'Calculate statistical values (total, average, median, min, max, count) on filtered expense data. Use this for numerical answers.',
    inputSchema: z.object({
      metric: z.enum(['total', 'average', 'median', 'min', 'max', 'count']).describe('Statistical metric to compute'),
      ...commonFilters
    })
  }),

  aggregate_expenses: tool({
    description: 'Group expenses and calculate aggregated totals. Useful for breakdowns (e.g., spending by category, top spending areas).',
    inputSchema: z.object({
      groupBy: z.enum(['category', 'month', 'vendor']).describe('The field to group expenses by'),
      ...commonFilters,
      limit: z.number().optional().describe('Limit the number of grouped results (e.g., top 3 categories)')
    })
  })
};

// Tool execution handlers
export function executeTool(
  name: string,
  args: any,
  expenses: Expense[]
): any {
  const filtered = filterAndCleanExpenses(expenses, args);

  switch (name) {
    case 'filter_expenses': {
      const limit = args.limit ?? 30;
      const count = filtered.length;
      const truncated = filtered.slice(0, limit);
      return {
        totalMatchingCount: count,
        returnedCount: truncated.length,
        expenses: truncated.map(e => ({
          date: e.date,
          amount: e.amount,
          category: e.category,
          vendor: e.vendor
        })),
        isTruncated: count > limit
      };
    }

    case 'calculate_statistics': {
      const amounts = filtered.map(e => e.amount);
      const count = filtered.length;
      if (count === 0) {
        return { metric: args.metric, value: 0, count: 0 };
      }

      let value = 0;
      switch (args.metric) {
        case 'total':
          value = sum(amounts);
          break;
        case 'average':
          value = mean(amounts);
          break;
        case 'median':
          value = median(amounts);
          break;
        case 'min':
          value = min(amounts);
          break;
        case 'max':
          value = max(amounts);
          break;
        case 'count':
          value = count;
          break;
      }

      return {
        metric: args.metric,
        value: parseFloat(value.toFixed(2)),
        count
      };
    }

    case 'aggregate_expenses': {
      const groups: Record<string, { total: number; count: number }> = {};

      for (const e of filtered) {
        let key = 'unknown';
        if (args.groupBy === 'category') {
          key = e.category || 'uncategorized';
        } else if (args.groupBy === 'vendor') {
          key = e.vendor;
        } else if (args.groupBy === 'month') {
          // Date format: YYYY-MM-DD
          key = e.date.substring(0, 7); // YYYY-MM
        }

        if (!groups[key]) {
          groups[key] = { total: 0, count: 0 };
        }
        groups[key].total += e.amount;
        groups[key].count += 1;
      }

      let aggregatedList = Object.entries(groups).map(([name, stats]) => ({
        name,
        total: parseFloat(stats.total.toFixed(2)),
        count: stats.count
      }));

      // Sort by total descending
      aggregatedList.sort((a, b) => b.total - a.total);

      if (args.limit !== undefined) {
        aggregatedList = aggregatedList.slice(0, args.limit);
      }

      return {
        groupBy: args.groupBy,
        results: aggregatedList,
        totalMatchingCount: filtered.length
      };
    }

    default:
      throw new Error(`Unsupported tool name: ${name}`);
  }
}
