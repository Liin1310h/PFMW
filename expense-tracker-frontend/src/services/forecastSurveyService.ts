import API from "./api";

import type {
  ForecastSurvey,
  SaveForecastSurveyPayload,
} from "../types/forecastSurvey";

export const getForecastSurvey = async (): Promise<ForecastSurvey> => {
  const response = await API.get<ForecastSurvey>("/forecast/survey");
  return response.data;
};

export const saveForecastSurvey = async (
  payload: SaveForecastSurveyPayload,
): Promise<ForecastSurvey> => {
  const response = await API.put<ForecastSurvey>("/forecast/survey", payload);

  return response.data;
};
