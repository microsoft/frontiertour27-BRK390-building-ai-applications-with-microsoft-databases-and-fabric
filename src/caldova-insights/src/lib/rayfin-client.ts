//-----------------------------------------------------------------------
// <copyright company="Microsoft Corporation">
//        Copyright (c) Microsoft Corporation.  All rights reserved.
//        Licensed under the MIT license. See LICENSE file in the project root for full license information.
// </copyright>
//-----------------------------------------------------------------------

import { browserSession } from "@microsoft/rayfin-auth";
import { RayfinClient } from "@microsoft/rayfin-client";
import { functionsService } from "@microsoft/rayfin-functions";
import { resolveRayfinFunctionsBaseUrl } from "@microsoft/rayfin-local-dev";
import type { AppFunctionsSchema } from "../../rayfin/functions/src/types.ts";

function createClient(baseUrl: string, publishableKey: string) {
    return RayfinClient.create({
        baseUrl,
        publishableKey,
        auth: browserSession({ storage: true }),
        services: { functions: functionsService<AppFunctionsSchema>() },
        functionsBaseUrl: resolveRayfinFunctionsBaseUrl(),
    });
}

export type AppRayfinClient = ReturnType<typeof createClient>;

let _client: AppRayfinClient | undefined;

/**
 * Returns the pre-configured RayfinClient singleton.
 */
export function getRayfinClient(): AppRayfinClient {
    if (!_client) {
        const apiUrl = import.meta.env.VITE_RAYFIN_API_URL;
        const publishableKey = import.meta.env.VITE_RAYFIN_PUBLISHABLE_KEY;

        if (!apiUrl || !publishableKey) {
            throw new Error(`Missing required env vars for creating rayfin client - run 'npx rayfin up'`);
        }

        _client = createClient(apiUrl, publishableKey);
    }

    return _client;
}