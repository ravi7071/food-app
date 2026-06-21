import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Maximize payload limits for base64 image uploads
  app.use(express.json({ limit: "15mb" }));

  // Initialize Gemini API client with support for GOOGLE_API_KEY or GEMINI_API_KEY fallback
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("Warning: Neither GOOGLE_API_KEY nor GEMINI_API_KEY is defined in environment variables.");
  }

  const ai = new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const POLICY_DOCUMENT = `FoodFix Customer Support Policy

1. Refund Policy
Customers may be eligible for a refund if:
- The order is cancelled by the restaurant.
- The order is not delivered.
- The delivered food is spoiled, unsafe, or not edible.
- A major item is missing from the order.
- The wrong item is delivered.

Refunds are not guaranteed automatically. Final refund approval may require review by the FoodFix support team.

2. Refund Timeline
Once approved, refunds usually take 3 to 7 business days to reflect in the customer's original payment method.
Wallet refunds may reflect faster.

3. Delay Compensation Policy
If an order is delayed, the customer may be eligible for an apology coupon depending on the delay duration and order value.
A delayed order does not always mean automatic refund.
If the customer wants exact live order status, the issue should be escalated to a human agent.

4. Cancellation Policy
Customers can cancel an order before the restaurant starts preparing it.
Once preparation has started, cancellation may not be allowed.
If the order is extremely delayed, FoodFix support may review the case.

5. Coupon Policy
Only one coupon can be applied per order unless clearly mentioned in the offer.
Coupons may fail if the order does not meet minimum order value, restaurant eligibility, location eligibility, or payment method conditions.

6. Missing or Wrong Item Policy
If an item is missing or the wrong item is delivered, the customer should report it through support.
FoodFix may ask for order details or an image.
Refund or replacement depends on verification.

7. Food Quality Policy
If food is spoiled, unsafe, spilled, leaked, or packaging is damaged, the customer should upload a clear image.
FoodFix support will review the complaint.
The customer may be eligible for refund, coupon, or replacement depending on the case.

8. Human Escalation Policy
Escalate to a human agent if:
- The customer asks for a human.
- The issue needs payment verification.
- The issue needs live order tracking.
- The issue is unclear.
- The customer is very angry.
- The AI is not sure about the answer.`;

  // Post API request
  app.post("/api/chat", async (req: express.Request, res: express.Response) => {
    try {
      const { query, image, history = [] } = req.body;

      if (!query && !image) {
        return res.status(400).json({ error: "Query or image is required" });
      }

      // Convert history list to formatted string
      const historyText = history
        .map((h: { text: string; isBot: boolean }) => `${h.isBot ? "Assistant" : "Customer"}: ${h.text}`)
        .join("\n");

      let finalPrompt = "";
      const parts: any[] = [];

      if (image) {
        // Prompt 2: Food quality visual check prompt
        finalPrompt = `You're a helpful assistant of a food service company called food fix,
please respond to user's query, be courteous.
Use the following policy document -
{policy_document}.
Check the food quality and if the food quality is bad- food is burnt or there is mould then tell him that refund is being processed and also apologize
Here is the query - {query}.
Use the following historical conversation -
{history_text}`;

        finalPrompt = finalPrompt
          .replace("{policy_document}", POLICY_DOCUMENT)
          .replace("{query}", query || "Please analyze this food image.")
          .replace("{history_text}", historyText || "None");

        let mimeType = "image/jpeg";
        let base64Data = image;

        if (image.startsWith("data:")) {
          const match = image.match(/^data:([^;]+);base64,(.+)$/);
          if (match) {
            mimeType = match[1];
            base64Data = match[2];
          }
        }

        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
        parts.push({ text: finalPrompt });
      } else {
        // Prompt 1: Policy and general text query prompt
        finalPrompt = `You're a helpful assistant of a food service company called food fix, please respond to user's query, be courteous. Here is the query - {query}.
Use the following policy document - {policy_document}
Use the following historical conversation - {history_text}`;

        finalPrompt = finalPrompt
          .replace("{policy_document}", POLICY_DOCUMENT)
          .replace("{query}", query)
          .replace("{history_text}", historyText || "None");

        parts.push({ text: finalPrompt });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: parts,
        config: {
          systemInstruction: `You are a supportive, courteous automated chatbot for FoodFix. Your answers must be grounded strictly in the FoodFix Customer Support Policy. You are only allowed to answer questions that are either policy-related or food-quality-related.

YOUR ARCHITECTURAL PROTOCOLS:
1. ONLY policy-related and food quality-related questions should be answered.
2. If a query is NOT policy-related and NOT food quality-related, categorize as 'off_topic'. In the 'reply', explain politely in a single sentence that you can only assist with policy questions and food quality support, and decline to answer.
3. If the query is food-quality related but NO IMAGE has been provided, you must ask the user to upload a clear image of the food for quality verification. Set 'shouldUploadImage' to true.
4. If an IMAGE HAS been provided:
  - Visually evaluate the food image.
  - If the food looks bad (e.g., burnt, has mould, looks rotten, spoiled, spilled/damaged packaging), APOLOGIZE and state that a refund is being processed. Mark 'escalateToHuman' as false.
  - If the food does NOT look corrupt, bad, mouldy, or burnt (meaning the image looks normal or has no apparent visual defects), say: "The image doesn't appear to show any bad or corrupt food. I will now connect you to a human agent who can review your concern." and set 'escalateToHuman' to true.
5. If the query meets any triggers of 'Human Escalation Policy' (the customer explicitly requests a human, the issue involves live tracking or live order status, there's a payment verification concern, the customer is extremely angry, or you are unsure of the policy), set 'escalateToHuman' to true.

Always return a valid JSON object matching the JSON schema provided. Output nothing else.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: {
                type: Type.STRING,
                description: "Must be 'policy', 'food_quality', 'escalate', or 'off_topic'.",
              },
              reply: {
                type: Type.STRING,
                description: "The courteous conversational response to of FoodFix assistant. Grounded in the Policy document.",
              },
              shouldUploadImage: {
                type: Type.BOOLEAN,
                description: "True if the query is food quality related and no image is attached yet, so we need to prompt for an image.",
              },
              escalateToHuman: {
                type: Type.BOOLEAN,
                description: "True if we must escalate the chat to a live support representative based on any escalation triggers or food not being corrupt.",
              },
            },
            required: ["category", "reply", "shouldUploadImage", "escalateToHuman"],
          },
        },
      });

      const rawResult = response.text || "{}";
      const resultObj = JSON.parse(rawResult.trim());
      res.json(resultObj);
    } catch (err: any) {
      console.error("Endpoint error:", err);
      res.status(500).json({ error: err?.message || "Internal server error" });
    }
  });

  // Serve static build or delegate to Vite development client middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: express.Request, res: express.Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server launched on http://0.0.0.0:${PORT}`);
  });
}

startServer();
