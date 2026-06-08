import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpeg from "fluent-ffmpeg";
import OpenAI from "openai";
import { config } from "../config.js";

async function convertOggToMp3(inputPath: string, outputPath: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    ffmpeg(inputPath)
      .audioCodec("libmp3lame")
      .format("mp3")
      .on("end", () => resolve())
      .on("error", reject)
      .save(outputPath);
  });
}

export async function transcribeVoiceMessage(oggBuffer: Buffer): Promise<string> {
  const tmpDir = path.join("tmp", "audio");
  await mkdir(tmpDir, { recursive: true });

  const id = randomUUID();
  const oggPath = path.join(tmpDir, `${id}.ogg`);
  const mp3Path = path.join(tmpDir, `${id}.mp3`);

  try {
    await writeFile(oggPath, oggBuffer);
    await convertOggToMp3(oggPath, mp3Path);

    const client = new OpenAI({ apiKey: config.openaiApiKey() });
    const transcription = await client.audio.transcriptions.create({
      file: await OpenAI.toFile(
        await import("node:fs").then((fs) => fs.promises.readFile(mp3Path)),
        `${id}.mp3`,
      ),
      model: "whisper-1",
    });

    const text = transcription.text.trim();
    if (!text) {
      throw new Error("Voice message transcription was empty");
    }

    return text;
  } finally {
    await Promise.allSettled([unlink(oggPath), unlink(mp3Path)]);
  }
}
