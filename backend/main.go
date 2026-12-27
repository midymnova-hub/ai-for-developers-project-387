package main

import (
	"log"
	"net/http"
	"os"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/httpapi"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	svc, err := booking.NewService(nil)
	if err != nil {
		log.Fatal(err)
	}

	addr := ":" + port
	log.Printf("listening on %s", addr)
	if err := http.ListenAndServe(addr, httpapi.NewRouter(svc)); err != nil {
		log.Fatal(err)
	}
}
