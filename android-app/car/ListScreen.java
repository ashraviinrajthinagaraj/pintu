package io.github.ashraviinrajthinagaraj.pintu.car;

import androidx.annotation.NonNull;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.model.Action;
import androidx.car.app.model.ItemList;
import androidx.car.app.model.ListTemplate;
import androidx.car.app.model.Row;
import androidx.car.app.model.SearchTemplate;
import androidx.car.app.model.Template;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Where to go, chosen on the car's screen: home, work and places gone to lately,
 * or a search (typed only when parked: Android Auto says when).
 */
final class ListScreen extends Screen implements CarWeb.Listener {
    private static final int MOST = 8;

    private final CarWeb web;
    private final boolean search;
    private JSONArray items;
    private boolean loading;
    private String typed = "";

    ListScreen(@NonNull CarContext car, @NonNull CarWeb web, boolean search) {
        super(car);
        this.web = web;
        this.search = search;
        web.addListener(this);
        getLifecycle().addObserver(new DefaultLifecycleObserver() {
            @Override
            public void onDestroy(@NonNull LifecycleOwner owner) {
                web.removeListener(ListScreen.this);
            }
        });
        if (!search) {
            loading = true;
            web.command("places", null);
        }
    }

    @Override
    public void onPlaces(JSONArray list) {
        if (search) return;
        items = list;
        loading = false;
        invalidate();
    }

    @Override
    public void onResults(JSONArray list) {
        if (!search) return;
        items = list;
        loading = false;
        invalidate();
    }

    private ItemList list(String lang) {
        ItemList.Builder list = new ItemList.Builder();
        int n = items == null ? 0 : Math.min(items.length(), MOST);
        for (int i = 0; i < n; i++) {
            JSONObject p = items.optJSONObject(i);
            if (p == null) continue;
            String id = p.optString("id");
            String name = p.optString("name");
            Row.Builder row = new Row.Builder().setTitle(name.isEmpty() ? "?" : name);
            String detail = p.optString("detail");
            String far = p.optString("far");
            String text = detail.isEmpty() ? far : far.isEmpty() ? detail : far + " · " + detail;
            if (!text.isEmpty()) row.addText(text);
            row.setOnClickListener(() -> {
                web.command("go", CarWeb.one("id", id));
                getScreenManager().popToRoot();
            });
            list.addItem(row.build());
        }
        String empty = search && items == null ? "searchHint" : search ? "noResults" : "noPlaces";
        list.setNoItemsMessage(Cards.word(lang, empty));
        return list.build();
    }

    @NonNull
    @Override
    public Template onGetTemplate() {
        String lang = web.lang();
        if (search) {
            SearchTemplate.Builder b = new SearchTemplate.Builder(new SearchTemplate.SearchCallback() {
                @Override
                public void onSearchTextChanged(@NonNull String text) {
                    typed = text;
                }

                @Override
                public void onSearchSubmitted(@NonNull String text) {
                    typed = text;
                    loading = true;
                    web.command("search", CarWeb.one("q", text));
                    invalidate();
                }
            });
            b.setHeaderAction(Action.BACK).setSearchHint(Cards.word(lang, "searchHint")).setShowKeyboardByDefault(true);
            if (!typed.isEmpty()) b.setInitialSearchText(typed);
            if (loading) b.setLoading(true);
            else b.setItemList(list(lang));
            return b.build();
        }
        ListTemplate.Builder b = new ListTemplate.Builder().setTitle(Cards.word(lang, "places")).setHeaderAction(Action.BACK);
        if (loading) b.setLoading(true);
        else b.setSingleList(list(lang));
        return b.build();
    }
}
