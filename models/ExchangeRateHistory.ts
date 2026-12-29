import { Schema, model, models } from "mongoose";

// Una cotización del dólar oficial BNA por día (_id = "AAAA-MM-DD"): la de las 17 hs de Argentina
// o, si ese día no se registró, la que informa la serie histórica.
const ExchangeRateHistorySchema = new Schema(
    {
        _id: { type: String, required: true },
        buy: { type: Number, required: true },
        sell: { type: Number, required: true },
        source: { type: String, required: true },
    },
    { timestamps: true },
);

export const ExchangeRateHistoryModel =
    models.ExchangeRateHistory || model("ExchangeRateHistory", ExchangeRateHistorySchema, "exchange_rate_history");
