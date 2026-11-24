// exact-map-link on Android. Exact's own `openURL` opens only http, https, mailto and tel on Android,
// and cannot limit an intent to one app, so this module launches a link's attempts (links.ts
// `attemptsFor(link, "android")`) and answers what opened:
//
// 1. `app`: the app's own URL, limited with `setPackage` to each of its packages in turn (OsmAnd has
//    two), so nothing else can take it. A missing app throws `ActivityNotFoundException`; nothing
//    is asked first, so no `<queries>` entry is needed (Exact allows none for map apps).
// 2. `system`: a `geo:` intent with no package: Android's chooser of every installed map app (or
//    the one default).
// 3. `web`: the https page, in the browser or the app that claims the link.
//
// Every outcome is an answer, `failed` included: a mutation whose native call errors never runs its
// `then`, so an error would leave the app without a result. The embedder decides first
// (`context.leave`): a refusal answers `failed`. Under the agent nothing opens: the first attempt is journaled and answered as opened.
package exact.maplink

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import dev.exact.canvas.ExactExtension
import dev.exact.canvas.ExtensionContext
import org.json.JSONObject

class MapLinkModule(context: ExtensionContext) : ExactExtension(context) {
    private data class Attempt(val via: String, val url: String, val pkg: String?)

    private fun say(line: String) = context.log("map-link: $line")

    override fun later(name: String, args: JSONObject, reply: (JSONObject) -> Unit) {
        when (name) {
            "openMapLink" -> open(args, reply)
            else -> reply(JSONObject().put("error", "NotSupportedError"))
        }
    }

    /** The app's URL once per package (or once with none), then the chooser, then the web. */
    private fun attempts(args: JSONObject): List<Attempt> = buildList {
        val app = args.optString("appUrl")
        if (app.isNotEmpty()) {
            val packages = args.optString("appPackage").split(',').map { it.trim() }.filter { it.isNotEmpty() }
            if (packages.isEmpty()) add(Attempt("app", app, null)) else packages.forEach { add(Attempt("app", app, it)) }
        }
        val system = args.optString("systemUrl")
        if (system.isNotEmpty()) add(Attempt("system", system, null))
        val web = args.optString("webUrl")
        if (web.isNotEmpty()) add(Attempt("web", web, null))
    }

    private fun answer(via: String, url: String) = JSONObject().put("via", via).put("url", url)

    /** The scheme and the package, never the place: the journal does not keep where people go. */
    private fun named(a: Attempt) = "${a.via} ${Uri.parse(a.url).scheme ?: "?"}${a.pkg?.let { " ($it)" } ?: ""}"

    private fun open(args: JSONObject, reply: (JSONObject) -> Unit) {
        val app = args.optString("app")
        val list = attempts(args)
        if (list.isEmpty()) {
            say("$app: no URL to open")
            return reply(answer("failed", ""))
        }
        if (context.agent) {
            say("$app: ${named(list.first())} (agent: not launched)")
            return reply(answer(list.first().via, list.first().url))
        }
        val activity = context.activity
        if (activity == null) {
            say("$app: no activity to open the map app from")
            return reply(answer("failed", ""))
        }
        activity.runOnUiThread {
            for (a in list) {
                if (!context.leave(a.url, "external")) {
                    say("$app: the embedder kept the app from leaving")
                    reply(answer("failed", ""))
                    return@runOnUiThread
                }
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(a.url))
                if (a.pkg != null) intent.setPackage(a.pkg)
                try {
                    activity.startActivity(intent)
                    say("$app: opened ${named(a)}")
                    reply(answer(a.via, a.url))
                    return@runOnUiThread
                } catch (e: ActivityNotFoundException) {
                    say("$app: nothing takes ${named(a)}")
                } catch (e: SecurityException) {
                    say("$app: refused ${named(a)}")
                }
            }
            reply(answer("failed", ""))
        }
    }
}
