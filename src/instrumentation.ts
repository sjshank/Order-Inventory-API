import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader, type IMetricReader } from '@opentelemetry/sdk-metrics';

// Explain: This file sets up OpenTelemetry instrumentation for the application.
// It configures tracing and metrics exporters to send telemetry data to an OTLP collector.
// The instrumentation is only started if the OTEL_EXPORTER_OTLP_ENDPOINT environment variable is set.
// Sampling and resource attributes (environment, version) are read from OTEL_TRACES_SAMPLER and OTEL_RESOURCE_ATTRIBUTES; see .env.example.

// Only start telemetry when a collector is configured. Local runs and tests stay quiet.
const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

const sdk = endpoint
  ? new NodeSDK({
      serviceName: process.env.OTEL_SERVICE_NAME ?? 'order-inventory-api',
      traceExporter: new OTLPTraceExporter(),
      metricReaders: [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter(),
          exportIntervalMillis: 15_000,
        }),
      ] as IMetricReader[],
      instrumentations: [
        getNodeAutoInstrumentations({
          // File system spans are noisy and rarely useful for an API.
          '@opentelemetry/instrumentation-fs': { enabled: false },
          // DNS and TCP socket spans are enabled by default but add low-value noise to API traces.
          '@opentelemetry/instrumentation-dns': { enabled: false },
          '@opentelemetry/instrumentation-net': { enabled: false },
        }),
      ],
    })
  : undefined;

sdk?.start();

// Flush pending spans and metrics. Called by server.ts after the HTTP server, DB pool, and Redis have closed.
export const shutdownTelemetry = async () => {
  await sdk?.shutdown();
};
