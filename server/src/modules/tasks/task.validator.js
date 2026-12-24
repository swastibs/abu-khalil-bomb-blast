import Joi from "joi";

const strictObject = (shape = {}) => Joi.object(shape).unknown(false);
const requestSchema = ({ body, query, params }) =>
  Joi.object({
    body: (body ?? strictObject()).default({}),
    query: (query ?? strictObject()).default({}),
    params: (params ?? strictObject()).default({}),
  }).unknown(false);

const taskId = Joi.string().guid({ version: ["uuidv4"] });
const title = Joi.string().trim().min(1).max(200);
const dateOnly = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      return helpers.error("string.dateOnly");
    }
    return value;
  })
  .messages({ "string.dateOnly": "{{#label}} must be a valid calendar date" });
const dueDate = dateOnly.allow(null);
const dueTime = Joi.string()
  .pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  .allow(null);
const tags = Joi.array()
  .items(Joi.string().trim().lowercase().min(1).max(50))
  .max(20)
  .unique();
const status = Joi.string().valid("todo", "in_progress", "completed");
const taskFields = {
  title,
  notes: Joi.string().max(10_000),
  status,
  priority: Joi.number().integer().min(1).max(4),
  important: Joi.boolean(),
  urgent: Joi.boolean(),
  dueDate,
  dueTime,
  tags,
};

const createTaskBody = strictObject({
  ...taskFields,
  title: title.required(),
}).with("dueTime", "dueDate");
const updateTaskBody = strictObject(taskFields).min(1);
const subtaskBody = strictObject({ title: title.required() });
const updateSubtaskBody = strictObject({
  title,
  completed: Joi.boolean(),
}).min(1);

export const taskSchemas = {
  empty: requestSchema({}),
  create: requestSchema({ body: createTaskBody }),
  list: requestSchema({
    query: strictObject({
      view: Joi.string()
        .valid("today", "upcoming", "all", "completed")
        .default("all"),
      search: Joi.string().trim().min(1).max(200),
      status,
      priority: Joi.number().integer().min(1).max(4),
      important: Joi.boolean(),
      urgent: Joi.boolean(),
      tag: Joi.string().trim().lowercase().min(1).max(50),
      dueFrom: dateOnly,
      dueTo: dateOnly,
      limit: Joi.number().integer().min(1).max(100).default(20),
      cursor: Joi.string().max(512),
    }),
  }),
  byId: requestSchema({
    params: strictObject({ taskId: taskId.required() }),
  }),
  subtaskById: requestSchema({
    params: strictObject({
      taskId: taskId.required(),
      subtaskId: taskId.required(),
    }),
  }),
  update: requestSchema({
    body: updateTaskBody,
    params: strictObject({ taskId: taskId.required() }),
  }),
  createSubtask: requestSchema({
    body: subtaskBody,
    params: strictObject({ taskId: taskId.required() }),
  }),
  updateSubtask: requestSchema({
    body: updateSubtaskBody,
    params: strictObject({
      taskId: taskId.required(),
      subtaskId: taskId.required(),
    }),
  }),
};
