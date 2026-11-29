import client from 'prom-client';

export const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

export const detectRequests = new client.Counter({
  name: 'aidetect_detect_requests_total',
  help: 'Detection submissions by modality and whether served from cache',
  labelNames: ['modality', 'cached'],
  registers: [registry],
});

export const jobDuration = new client.Histogram({
  name: 'aidetect_job_duration_seconds',
  help: 'End-to-end job processing time',
  labelNames: ['modality', 'outcome'],
  buckets: [0.1, 0.25, 0.5, 1, 2, 3, 5, 10, 30, 60],
  registers: [registry],
});

export const verdicts = new client.Counter({
  name: 'aidetect_verdicts_total',
  help: 'Verdicts produced',
  labelNames: ['modality', 'verdict'],
  registers: [registry],
});
