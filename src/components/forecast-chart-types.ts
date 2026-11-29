export type PollutantKey = "pm25" | "pm10" | "no2" | "o3";

export interface SeriesMeta {
  key: PollutantKey;
  label: string;
  stroke: string;
  dashArray?: string;
  who24h?: number;
}

export const SERIES_CONFIG: readonly SeriesMeta[] = [
  { key: "pm25", label: "PM2.5", stroke: "#45C6E8", who24h: 15 },
  { key: "pm10", label: "PM10", stroke: "#F1AC51", who24h: 45 },
  { key: "no2", label: "NO₂", stroke: "#29B99A", dashArray: "5 3", who24h: 25 },
  { key: "o3", label: "O₃", stroke: "#C084FC", dashArray: "2 3", who24h: 100 },
] as const;
