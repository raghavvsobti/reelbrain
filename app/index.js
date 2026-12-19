// The background task must be registered before the app loads.
import { registerQueueTask } from "./src/background";

registerQueueTask();

import "expo-router/entry";
