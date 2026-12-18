import SwiftUI

struct ContentView: View {
    // PC 中控地址（局域网 / Tailscale），存在本地偏好里；手机不直连 PS4 推理。
    @AppStorage("agent_base_url") private var baseURL: String = "http://192.168.11.7:8787/"
    @State private var editing: Bool = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                TextField("PC 中控地址", text: $baseURL)
                    .textFieldStyle(RoundedBorderTextFieldStyle())
                Button(editing ? "收起" : "地址") {
                    editing.toggle()
                }
            }
            .padding(8)
            .background(Color(.systemBackground))

            if let url = URL(string: baseURL) {
                AgentWebView(url: url)
            } else {
                Text("地址无效，请检查").padding()
            }
        }
    }
}
