"""Messages shown to the user. One key, both languages: key = ("日本語", "English")."""

TEXT = {
    # Server and file selection
    "entry_range": ("entry 範囲外", "Event number out of range"),
    "bad_path": ("未登録のパス", "Unknown path"),
    "switched": ("別の画面で入力が切り替わりました。ページを再読み込みしてください",
                 "The input was changed in another window. Reload this page"),
    "bad_action": ("操作が不正です", "Invalid request"),
    "bad_picker": ("不正な選択方法", "Invalid way to choose a file"),
    "choose_file": ("WCSim ROOT ファイルを選択", "Choose a WCSim ROOT file"),
    "choose_folder": ("ROOT ファイルのあるフォルダを選択", "Choose a folder with ROOT files"),
    "choose_timeout": ("選択がタイムアウトしました。もう一度お試しください", "The file dialog timed out. Please try again"),
    "choose_failed": ("選択画面を開けません {detail}", "Cannot open the file dialog {detail}"),
    "not_regular": ("通常のファイルを選択してください（対応形式 {types}）", "Choose a regular file ({types})"),
    "file_changed": ("選択後にファイルが変わりました。選択し直してください",
                     "The file changed after you chose it. Please choose it again"),
    "too_short": ("空または短すぎる ROOT ファイルです", "The ROOT file is empty or too short"),
    "not_root": ("ROOT ファイルではありません", "This is not a ROOT file"),
    "empty_folder": ("直下に対応するファイル（{types}）がありません。別のフォルダを選んでください",
                     "No supported file ({types}) directly in this folder. Choose another one"),
    "reopen_list": ("ファイル一覧を開き直してください", "Open the file list again"),
    "need_environment": (
        "WCSim 用の環境が指定されていません。--lib で libWCSimRoot を指定するか、Mac アプリで環境を選んでください。同梱のサンプルはそのまま閲覧できます",
        "No WCSim environment was given. Pass libWCSimRoot with --lib, or choose the environment in the Mac app. "
        "The built-in examples keep working"),
    "reader_stopped": ("ROOT の読取処理が停止しました。ファイルと辞書の互換性を確認してください",
                       "The ROOT reader stopped. Check that the dictionary matches the file"),
    "no_pyroot": ("PyROOT を読み込めません。PyROOT が使える Python 環境を選んでください ({detail})",
                  "Cannot import PyROOT. Choose a Python environment that provides it ({detail})"),
    # Reading WCSim files
    "bad_offset": ("時刻オフセットが不正です", "Invalid time offset"),
    "dictionary_load": ("WCSim 辞書を読み込めません", "Cannot load the WCSim dictionary"),
    "root_open": ("ROOT ファイルを開けません", "Cannot open the ROOT file"),
    "dictionary_mismatch": ("辞書がファイルと一致しません {name}。ファイルを作った版の WCSim を指定してください",
                            "The dictionary does not match the file ({name}). Use the WCSim version that wrote it"),
    "not_wcsim": ("WCSim の事象ツリー wcsimT と1件の幾何情報 wcsimGeoT が必要です。入力形式を確認してください",
                  "The file needs the WCSim event tree wcsimT and one geometry entry in wcsimGeoT"),
    "no_id": ("ID の記録がありません", "The file has no ID branch"),
    "offset_mismatch": ("保存 offset {saved} ns と指定値が一致しません", "The stored offset {saved} ns differs from the given value"),
    "empty_input": ("イベントがありません", "The file has no events"),
    "root_profile": ("WCSim ROOT {root} • {branches} • cm/ns/MeV • Z 軸円筒を想定 • 頂点の時刻単位 {unit}",
                     "WCSim ROOT {root} • {branches} • cm/ns/MeV • cylinder along Z assumed • vertex time unit {unit}"),
    "read_failed": ("entry を読み取れません", "Cannot read this event"),
    "bad_location": ("未対応の PMT 位置区分 {loc}", "Unsupported PMT location code {loc}"),
    "bad_pmts": ("PMT がないか、ID が重複しています", "No PMTs, or duplicate PMT IDs"),
    "bad_size": ("円筒寸法を確認できません", "Cannot determine the cylinder size"),
    "count_mismatch": ("{label} 件数不一致 {n}/{expected}", "{label}: expected {expected} entries, found {n}"),
    "no_geometry": ("{gid} に保存記録がありますが、対応する幾何情報がありません", "{gid} has records but no matching geometry"),
    "run_mismatch": ("{gid} run/event 不一致", "{gid}: run/event numbers differ"),
    "photon_index": ("光子の索引が不正です", "Invalid photon index"),
    "photon_count": ("光子数が一致しません", "The number of photons does not match"),
    "photon_pmt": ("光子と PMT の対応が一致しません", "Photons and PMTs do not match"),
    "no_gate": ("保存枠がありません", "The event has no trigger gate"),
    "unknown_pmt": ("PMT 未登録 {pid}", "Unknown PMT {pid}"),
    "no_digit": ("digit なし", "no digits"),
    # Warnings
    "warn_family": ("親 #{tid} の終点と娘の生成位置が不一致。崩壊拡大を保留",
                    "The end of parent #{tid} and the start of its daughters differ. Decay zoom is off for it"),
    "warn_duplicate": ("track {tid} 重複、同定保留", "Track {tid} is duplicated and was not identified"),
    "warn_orphan": ("track {tid} 親不明、同定保留", "The parent of track {tid} is unknown; it was not identified"),
    "warn_vertices": ("{gid} 頂点数が範囲外 ({n})。この枠の頂点は使用しません",
                      "{gid}: vertex count out of range ({n}). Vertices of this gate are not used"),
    "warn_light": ("光子の位置・時刻・親の対応を確認できない {n} 件の飛跡は発光区間不明",
                   "The light-emitting part of {n} tracks is unknown: photon position, time or parent could not be confirmed"),
    "warn_slot": ("{label} slot {i} 欠番", "{label}: slot {i} is empty"),
    "warn_boundary": ("壁面寸法なし。PMT 配置の寸法を使用", "No wall dimensions. Using the size of the PMT layout"),
    "warn_origin": ("共通原点未確認。ゲート間比較・残差は無効",
                    "Common time origin unconfirmed. Comparisons between gates and residuals are off"),
    "warn_no_gate": ("{layer} 保存枠なし", "{layer} has no trigger gate"),
    "warn_empty_gate": ("{gid} PMT 配置なしの空枠を除外", "{gid}: skipped an empty gate without PMTs"),
    "warn_basis": ("{gid} 基準未確定 {type}", "{gid}: time basis undetermined ({type})"),
    "warn_charge": ("{gid} 保存総電荷と digit 合計が不一致", "{gid}: the stored total charge differs from the sum of the digits"),
    "warn_vertex_unit": ("生成頂点の時刻単位が不明。生成頂点の t₀ を無効化",
                         "The time unit of the true vertices is unknown, so their t₀ is not used"),
}


def text(key, **values):
    """Both languages, for JSON. The viewer picks one. An unknown key is shown as it is."""
    ja, en = TEXT.get(key, (key, key))
    return dict(ja=ja.format(**values), en=en.format(**values)) if key in TEXT else dict(ja=ja, en=en)


class Problem(ValueError):
    def __init__(self, key, **values):
        self.key, self.text = key, text(key, **values)
        both = dict.fromkeys(self.text.values())
        super().__init__(" / ".join(both))


def describe(error):
    return getattr(error, "text", None) or str(error)
