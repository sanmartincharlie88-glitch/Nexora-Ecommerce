package com.nexora.common.util;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.parser.Parser;
import org.jsoup.safety.Safelist;

/**
 * Defence-in-depth for user-generated text: strips all markup before persistence so stored
 * content is plain text. Output encoding in the React frontend remains the primary XSS control.
 */
public final class TextSanitizer {

    private static final Document.OutputSettings OUTPUT = new Document.OutputSettings().prettyPrint(false);

    private TextSanitizer() {
    }

    public static String plainText(String input) {
        if (input == null) {
            return null;
        }
        String stripped = Jsoup.clean(input, "", Safelist.none(), OUTPUT);
        return Parser.unescapeEntities(stripped, false).strip();
    }
}
