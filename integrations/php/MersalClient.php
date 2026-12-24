<?php
final class MersalPartnerClient {
    private string $endpoint;
    private string $apiKey;

    public function __construct(string $apiKey, string $endpoint = 'https://gfuszjaetqnvytfcwkmu.supabase.co/functions/v1/mersal-partner-api') {
        $this->apiKey = $apiKey;
        $this->endpoint = $endpoint;
    }

    public function createOrder(array $order): array {
        return $this->request([
            'action' => 'create_order',
            'partner_reference' => (string)$order['reference'],
            'request_title' => $order['title'] ?? 'توصيل طلب متجر إلكتروني',
            'customer_phone' => (string)$order['customer_phone'],
            'delivery_address' => (string)$order['delivery_address'],
            'customer_note' => $order['note'] ?? '',
            'items' => $order['items'] ?? [],
        ]);
    }

    public function getOrder(string $reference): array {
        return $this->request(['action' => 'get_order', 'partner_reference' => $reference]);
    }

    private function request(array $payload): array {
        $ch = curl_init($this->endpoint);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'x-mersal-api-key: ' . $this->apiKey,
            ],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
            CURLOPT_TIMEOUT => 20,
        ]);
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        if ($raw === false) {
            $error = curl_error($ch);
            curl_close($ch);
            throw new RuntimeException($error);
        }
        curl_close($ch);
        $result = json_decode($raw, true) ?: [];
        if ($status < 200 || $status >= 300) {
            throw new RuntimeException($result['error'] ?? 'Mersal API request failed');
        }
        return $result['data'] ?? $result;
    }
}
