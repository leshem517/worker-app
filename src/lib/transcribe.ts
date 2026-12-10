import "server-only";
import OpenAI, { toFile } from "openai";

const MODEL = "gpt-transcribe";

let client: OpenAI | null = null;
function getClient() {
  // Reads OPENAI_API_KEY from .env.local.
  client ??= new OpenAI();
  return client;
}

/**
 * Turns a voice recording into text, in whatever language was spoken.
 * Returns "" when nothing was said, or null if the service failed.
 */
export async function transcribeAudio(audio: Blob, fileName: string): Promise<string | null> {
  try {
    const file = await toFile(audio, fileName, { type: audio.type });
    const result = await getClient().audio.transcriptions.create({ file, model: MODEL });
    return result.text.trim();
  } catch (error) {
    if (error instanceof OpenAI.AuthenticationError) {
      console.error("transcribe: the OPENAI_API_KEY in .env.local is not valid");
    } else if (error instanceof OpenAI.APIError) {
      console.error("transcribe: API error", error.status, error.message);
    } else {
      console.error("transcribe: failed", error);
    }
    return null;
  }
}
