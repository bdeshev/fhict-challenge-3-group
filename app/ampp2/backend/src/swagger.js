const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  failOnErrors: true,
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Smart Plant Watering API',
      version: '1.0.0',
      description: 'API for plants, watering, sensors and notifications',
    },
    servers: [{ url: `http://localhost:${process.env.PORT || 3000}` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        deviceAuth: { type: 'http', scheme: 'bearer', description: 'Shared DEVICE_API_KEY used by the ESP32 gateway' },
      },
      schemas: {
        User: {
          type: 'object',
          required: ['id', 'username', 'email', 'createdAt'],
          properties: {
            id: { type: 'integer', example: 1 },
            username: { type: 'string', example: 'john_doe' },
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            createdAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        Profile: {
          type: 'object',
          required: ['username', 'email', 'createdAt'],
          properties: {
            username: { type: 'string', example: 'john_doe' },
            email: { type: 'string', format: 'email', example: 'john@example.com' },
            profilePicture: { type: 'string', nullable: true, example: null },
            createdAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        Plant: {
          type: 'object',
          required: ['id', 'userId', 'name', 'species', 'threshold', 'autoMode', 'burstMs', 'soakMs', 'maxBursts', 'desiredRevision', 'isWatering', 'createdAt'],
          properties: {
            id: { type: 'integer', example: 1 },
            userId: { type: 'integer', example: 1 },
            name: { type: 'string', example: 'Basil' },
            species: { type: 'string', example: 'Ocimum basilicum' },
            deviceId: { type: 'string', nullable: true, maxLength: 128, example: 'powerpins-01' },
            moisture: { type: 'number', nullable: true, example: 34.5 },
            threshold: { type: 'number', minimum: 0, maximum: 100, example: 30 },
            autoMode: { type: 'boolean', example: true },
            burstMs: { type: 'integer', minimum: 500, maximum: 10000, default: 3000, example: 3000 },
            soakMs: { type: 'integer', minimum: 0, maximum: 600000, default: 20000, example: 20000 },
            maxBursts: { type: 'integer', minimum: 1, maximum: 50, default: 10, example: 10 },
            desiredRevision: { type: 'integer', minimum: 1, readOnly: true, example: 1 },
            isWatering: { type: 'boolean', example: false },
            lastWateredAt: { type: 'string', format: 'date-time', nullable: true },
            createdAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
            plantInformation: { $ref: '#/components/schemas/PlantInformation', nullable: true },
          },
        },
        PlantInformation: {
          type: 'object',
          properties: {
            species: { type: 'string', example: 'Ocimum basilicum' },
            description: { type: 'string', example: 'Culinary herb with sweet, aromatic leaves.' },
            wateringTips: { type: 'string', example: 'Keep soil moist but not soggy.' },
            sunlight: { type: 'string', example: 'Full sun' },
            idealMoistureMin: { type: 'number', example: 20 },
            idealMoistureMax: { type: 'number', example: 40 },
            cachedAt: { type: 'string', format: 'date-time', example: '2026-01-15T09:00:00.000Z' },
          },
        },
        WateringConfiguration: {
          type: 'object',
          required: ['threshold', 'autoMode', 'burstMs', 'soakMs', 'maxBursts', 'revision'],
          properties: {
            threshold: { type: 'number', minimum: 0, maximum: 100, example: 30 },
            autoMode: { type: 'boolean', example: true },
            burstMs: { type: 'integer', minimum: 500, maximum: 10000, example: 3000 },
            soakMs: { type: 'integer', minimum: 0, maximum: 600000, example: 20000 },
            maxBursts: { type: 'integer', minimum: 1, maximum: 50, example: 10 },
            revision: { type: 'integer', minimum: 0, example: 1 },
          },
        },
        DeviceCommand: {
          type: 'object',
          required: ['id', 'deviceId', 'durationMs', 'status', 'createdAt'],
          properties: {
            id: { type: 'integer', example: 1 },
            deviceId: { type: 'string', example: 'powerpins-01' },
            durationMs: { type: 'integer', minimum: 500, maximum: 10000, example: 3000 },
            status: { type: 'string', enum: ['pending', 'accepted'] },
            createdAt: { type: 'string', example: '2026-01-15 08:30:00' },
            acceptedAt: { type: 'string', nullable: true },
          },
        },
        Warning: {
          type: 'object',
          required: ['key', 'state'],
          properties: {
            key: { type: 'string', enum: ['soil_moisture', 'pump_attention'] },
            state: { type: 'string', enum: ['low', 'active'] },
          },
        },
        PlantStatus: {
          type: 'object',
          required: ['plant', 'device', 'warnings', 'watering', 'configuration'],
          properties: {
            plant: { $ref: '#/components/schemas/Plant' },
            device: {
              type: 'object',
              required: ['deviceId', 'online', 'lastSeenAt', 'pendingCommand'],
              properties: {
                deviceId: { type: 'string', nullable: true },
                online: { type: 'boolean', description: 'A real device report was accepted within the last 30 seconds' },
                lastSeenAt: { type: 'string', format: 'date-time', nullable: true },
                pendingCommand: { $ref: '#/components/schemas/DeviceCommand', nullable: true },
              },
            },
            warnings: { type: 'array', items: { $ref: '#/components/schemas/Warning' } },
            watering: {
              type: 'object',
              required: ['possible', 'reason'],
              properties: {
                possible: { type: 'boolean' },
                reason: { type: 'string', nullable: true },
              },
            },
            configuration: {
              type: 'object',
              required: ['desired', 'applied', 'synced'],
              properties: {
                desired: { $ref: '#/components/schemas/WateringConfiguration' },
                applied: { $ref: '#/components/schemas/WateringConfiguration', nullable: true },
                synced: { type: 'boolean', description: 'True only when device-reported applied values and revision match desired values' },
              },
            },
          },
        },
        PairingStep: {
          type: 'object',
          required: ['key', 'label', 'detail', 'status', 'value'],
          properties: {
            key: { type: 'string', enum: ['gateway_serial', 'wifi', 'uno_link', 'soil_sensor', 'pump_relay', 'calibration', 'configuration'] },
            label: { type: 'string' },
            detail: { type: 'string' },
            status: { type: 'string', enum: ['pending', 'ok', 'fail'] },
            value: { type: 'string', nullable: true },
          },
        },
        PairingSession: {
          type: 'object',
          required: ['id', 'plantId', 'deviceId', 'status', 'createdAt', 'updatedAt', 'connection', 'steps', 'datastreams', 'mode', 'error'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            plantId: { type: 'integer' },
            deviceId: { type: 'string' },
            status: { type: 'string', enum: ['waiting', 'connected', 'failed'] },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
            connection: {
              type: 'object',
              required: ['host', 'version', 'configPath'],
              properties: {
                host: { type: 'string', description: 'Actual request Host header' },
                version: { type: 'string', description: 'Backend package version' },
                configPath: { type: 'string', description: 'Resolved configured DATABASE_PATH' },
              },
            },
            steps: { type: 'array', items: { $ref: '#/components/schemas/PairingStep' } },
            datastreams: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string', enum: ['M', 'P', 'S', 'W', 'C', 'D', 'G'] },
                  name: { type: 'string', enum: ['moisture', 'pump', 'cycle', 'warning', 'command', 'diagnostics', 'configuration'] },
                },
              },
            },
            mode: { type: 'string', enum: ['auto', 'manual'] },
            error: { type: 'string', nullable: true, example: null },
          },
        },
        Notification: {
          type: 'object',
          required: ['id', 'userId', 'title', 'message', 'type', 'read', 'createdAt'],
          properties: {
            id: { type: 'integer', example: 1 },
            userId: { type: 'integer', example: 1 },
            title: { type: 'string', example: 'Plant needs water' },
            message: { type: 'string', example: 'Your basil plant is below the moisture threshold.' },
            type: { type: 'string', enum: ['warning'], example: 'warning' },
            read: { type: 'boolean', example: false },
            createdAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        SensorReading: {
          type: 'object',
          required: ['id', 'deviceId', 'rawValue', 'moisturePercent', 'timestamp'],
          properties: {
            id: { type: 'integer', example: 1 },
            deviceId: { type: 'string', example: 'esp32-basil-01' },
            rawValue: { type: 'number', example: 512 },
            moisturePercent: { type: 'number', example: 34.5 },
            timestamp: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        WateringHistory: {
          type: 'object',
          required: ['id', 'plantId', 'startedAt', 'duration', 'automatic', 'status'],
          properties: {
            id: { type: 'integer', example: 1 },
            plantId: { type: 'integer', example: 1 },
            startedAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
            duration: { type: 'integer', example: 3 },
            automatic: { type: 'boolean', example: false },
            completedAt: { type: 'string', format: 'date-time', nullable: true },
            status: { type: 'string', example: 'completed' },
          },
        },
        WateringStatus: {
          type: 'object',
          required: ['id', 'deviceId', 'isWatering', 'timestamp'],
          properties: {
            id: { type: 'integer', example: 1 },
            deviceId: { type: 'string', example: 'esp32-basil-01' },
            isWatering: { type: 'boolean', example: true },
            timestamp: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        PushToken: {
          type: 'object',
          required: ['id', 'platform', 'createdAt'],
          properties: {
            id: { type: 'integer', example: 1 },
            platform: { type: 'string', example: 'ios' },
            createdAt: { type: 'string', format: 'date-time', example: '2026-01-15T08:30:00.000Z' },
          },
        },
        Settings: {
          type: 'object',
          required: ['theme', 'language', 'notificationsEnabled', 'defaultAutoMode'],
          properties: {
            theme: { type: 'string', example: 'system' },
            language: { type: 'string', example: 'en' },
            notificationsEnabled: { type: 'boolean', example: true },
            defaultAutoMode: { type: 'boolean', example: false },
          },
        },
        Error: {
          type: 'object',
          required: ['success', 'message'],
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Something went wrong' },
          },
        },
        SensorReadingResponse: {
          type: 'object',
          required: ['reading', 'plant', 'wateringNeeded', 'command'],
          properties: {
            reading: { $ref: '#/components/schemas/SensorReading' },
            plant: { $ref: '#/components/schemas/Plant', nullable: true },
            wateringNeeded: { type: 'boolean', example: false },
            command: { type: 'string', example: 'NONE' },
          },
        },
      },
    },
  },
  apis: [path.join(__dirname, 'routes', '*.js').replace(/\\/g, '/')],
};

const spec = swaggerJsdoc(options);
console.log('Swagger paths found:', Object.keys(spec.paths || {}));

module.exports = spec;
