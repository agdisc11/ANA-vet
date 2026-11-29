const { z } = require('zod');

const contratarSchema = z.object({
  plan: z.enum(['clinica', 'hospital'], 'Plan no válido'),
});

module.exports = { contratarSchema };
