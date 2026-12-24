import Joi from "joi";

const strictObject = (shape = {}) => Joi.object(shape).unknown(false);
const requestSchema = ({ body, query, params }) =>
  Joi.object({
    body: (body ?? strictObject()).default({}),
    query: (query ?? strictObject()).default({}),
    params: (params ?? strictObject()).default({}),
  }).unknown(false);

const habitId = Joi.string().guid({ version: ["uuidv4"] });
const localDate = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      return helpers.error("string.localDate");
    }
    return value;
  })
  .messages({
    "string.localDate": "{{#label}} must be a valid calendar date",
  });
const dailySchedule = strictObject({
  frequency: Joi.string().valid("daily").required(),
});
const weeklySchedule = strictObject({
  frequency: Joi.string().valid("weekly").required(),
  weekdays: Joi.array()
    .items(Joi.number().integer().min(0).max(6))
    .min(1)
    .max(7)
    .unique()
    .required(),
});
const schedule = Joi.alternatives().try(dailySchedule, weeklySchedule);
const fields = {
  name: Joi.string().trim().min(1).max(100),
  description: Joi.string().max(2_000).allow(""),
  schedule,
};

export const habitSchemas = {
  empty: requestSchema({}),
  list: requestSchema({
    query: strictObject({
      archived: Joi.boolean().default(false),
    }),
  }),
  create: requestSchema({
    body: strictObject({
      name: fields.name.required(),
      description: fields.description,
      schedule: schedule.required(),
    }),
  }),
  byId: requestSchema({
    params: strictObject({ habitId: habitId.required() }),
  }),
  update: requestSchema({
    body: strictObject(fields).min(1),
    params: strictObject({ habitId: habitId.required() }),
  }),
  checkIn: requestSchema({
    body: strictObject({ localDate }),
    params: strictObject({ habitId: habitId.required() }),
  }),
  undoCheckIn: requestSchema({
    params: strictObject({
      habitId: habitId.required(),
      localDate: localDate.required(),
    }),
  }),
};
