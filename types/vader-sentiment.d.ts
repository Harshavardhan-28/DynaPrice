declare module "vader-sentiment" {
  export interface PolarityScore {
    neg: number;
    neu: number;
    pos: number;
    compound: number;
  }

  export interface SentimentIntensityAnalyzerType {
    polarity_scores: (text: string) => PolarityScore;
  }

  export const SentimentIntensityAnalyzer: SentimentIntensityAnalyzerType;

  const vader: {
    SentimentIntensityAnalyzer: SentimentIntensityAnalyzerType;
  };

  export default vader;
}
