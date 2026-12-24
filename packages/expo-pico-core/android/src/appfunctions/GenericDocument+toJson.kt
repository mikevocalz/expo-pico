package expo.modules.pico.appfunctions

import android.app.appsearch.GenericDocument
import org.json.JSONArray
import org.json.JSONObject

/**
 * The document's properties as a JSON object. AppSearch stores every property
 * as an array, so a property with one value becomes that value and a property
 * with several becomes a JSON array. Byte properties are left out.
 */
internal fun GenericDocument.toJson(): JSONObject {
  val json = JSONObject()
  for (name in propertyNames) {
    val values: List<Any> =
      when (val property = getProperty(name)) {
        is LongArray -> property.toList()
        is DoubleArray -> property.toList()
        is BooleanArray -> property.toList()
        is Array<*> -> property.mapNotNull { if (it is GenericDocument) it.toJson() else it as? String }
        else -> emptyList()
      }
    if (values.isEmpty()) continue
    json.put(name, if (values.size == 1) values[0] else JSONArray(values))
  }
  return json
}
