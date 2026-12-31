const mongoose = require('mongoose');
const User = require('../../models/User');
const Class = require('../../models/Class');
const Message = require('../../models/Message');
const Image = require('../../models/Image');
const AiChat = require('../../models/AiChat');

const MODELS = { users: User, classes: Class, messages: Message, images: Image, aichats: AiChat };

function serialize(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.id = String(obj._id || obj.id);
  delete obj._id;
  delete obj.__v;
  return obj;
}

class MongoAdapter {
  constructor(connection) {
    this.connection = connection;
  }

  async loadAll(collection) {
    const Model = MODELS[collection];
    if (!Model) throw new Error(`Unknown collection: ${collection}`);
    const docs = await Model.find().lean();
    return docs.map(serialize);
  }

  async insert(collection, obj) {
    const Model = MODELS[collection];
    const { id, ...rest } = obj;
    void id;
    const doc = await Model.create(rest);
    return serialize(doc);
  }

  async update(collection, id, patch) {
    const Model = MODELS[collection];
    const { id: _omit, ...rest } = patch;
    void _omit;
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await Model.findByIdAndUpdate(id, rest, { new: true, runValidators: true }).lean();
    return serialize(doc);
  }

  async remove(collection, id) {
    const Model = MODELS[collection];
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await Model.findByIdAndDelete(id);
    return Boolean(res);
  }

  async clear(collection) {
    const Model = MODELS[collection];
    await Model.deleteMany({});
  }
}

module.exports = MongoAdapter;
