import { defineMiddleware } from "astro:middleware";
import { guardAdminRoute } from "./lib/route-guard";

export const onRequest = defineMiddleware((context, next) => guardAdminRoute(context, next));
