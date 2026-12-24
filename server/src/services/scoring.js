export const BUCKETS = ['0-5', '6-10', '11+'];

export const bucketOf = (runs) => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);

export function scorePrediction(bucket, actualRuns) {
  const diff = Math.abs(BUCKETS.indexOf(bucket) - bucketOf(actualRuns));
  return diff === 0 ? 10 : diff === 1 ? 3 : 0;
}
