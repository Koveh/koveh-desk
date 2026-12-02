const GAZE_ENGINES = require("./gaze-engines.json");

function gazeEngineById(id) {
  return GAZE_ENGINES.find((item) => item.id === id) || GAZE_ENGINES[0];
}

module.exports = { GAZE_ENGINES, gazeEngineById };
